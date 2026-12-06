// Direct publishing with the official Instagram API.
// Docs: https://developers.facebook.com/docs/instagram-platform/content-publishing/
//
// Host: graph.facebook.com for apps created with "API setup with Unified
// login" (every new Meta app since 2026); graph.instagram.com for older apps
// set up with Instagram Login. Set by IG_GRAPH_HOST; the calls are the same.
//
//   One photo:
//   1. POST /{ig-user-id}/media          image_url + caption -> container id
//   2. GET  /{container-id}?fields=status_code              -> FINISHED
//   3. POST /{ig-user-id}/media_publish  creation_id         -> media id
//   Several photos (carousel, up to 10, the cover first):
//   1a. POST /{ig-user-id}/media  image_url + is_carousel_item=true, one per photo
//   1b. POST /{ig-user-id}/media  media_type=CAROUSEL + children + caption
//   then 2 and 3 as above with the carousel container.
//
// Retry safety: the container id is saved before publishing, and a saved
// mediaId means "already on Instagram". A retry therefore reuses the same
// item and, when possible, the same container, so it never creates a second
// product page nor (knowingly) a second post.
//
// What the official API cannot do: edit the caption of an existing post (the
// media update endpoint only accepts comment_enabled).

import { config, instagramConfigured } from '../config.js';
import { db } from '../db/index.js';
import * as Items from '../repos/items.js';
import { HttpError } from '../middleware/errors.js';
import { photoUrls } from './photos.js';
import { instagramCaption } from './text.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STALE_LOCK_MS = 5 * 60 * 1000;
const MAX_CAROUSEL = 10; // Instagram's limit

// The 1080×1350 versions of the garment's photos, cover first.
function instagramImages(item, origin) {
  return [item.photo, ...(item.extraPhotos || [])].slice(0, MAX_CAROUSEL).map((p) => photoUrls(p, origin)?.instagram);
}

async function createContainer(igUser, images, caption) {
  if (images.length === 1) return graph('POST', `${igUser}/media`, { image_url: images[0], caption });
  const children = [];
  for (const image_url of images) {
    children.push((await graph('POST', `${igUser}/media`, { image_url, is_carousel_item: 'true' })).id);
  }
  for (const id of children) await waitUntilFinished(id);
  return graph('POST', `${igUser}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption });
}

function graphUrl(pathname) {
  const { graphHost, apiVersion } = config.instagram;
  return `${graphHost}/${apiVersion}/${pathname}`;
}

async function graph(method, pathname, params = {}) {
  const body = new URLSearchParams({ ...params, access_token: config.instagram.accessToken });
  const url = method === 'GET' ? `${graphUrl(pathname)}?${body}` : graphUrl(pathname);
  const res = await fetch(url, {
    method,
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : body,
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const message = data.error?.error_user_msg || data.error?.message || `HTTP ${res.status}`;
    const err = new Error(message);
    err.graph = data.error;
    throw err;
  }
  return data;
}

async function waitUntilFinished(containerId) {
  // Images are usually ready in seconds; Meta suggests polling gently.
  for (let i = 0; i < 10; i++) {
    const { status_code: status } = await graph('GET', containerId, { fields: 'status_code' });
    if (status === 'FINISHED' || status === 'PUBLISHED') return status;
    if (status === 'ERROR' || status === 'EXPIRED') throw new Error(`Instagram rechazó la foto (${status}).`);
    await sleep(2000);
  }
  throw new Error('Instagram tardó demasiado en procesar la foto. Probá reintentar en un minuto.');
}

// If a previous attempt published but we never got the answer, find the post
// by its reference inside the caption.
async function findPublishedByRef(ref) {
  const { data = [] } = await graph('GET', `${config.instagram.userId}/media`, {
    fields: 'id,caption,permalink',
    limit: '25',
  });
  return data.find((m) => (m.caption || '').includes(`Ref. ${ref}`)) || null;
}

// Saves Instagram fields for a garment. Column names come from this fixed
// list; values are parameters.
async function save(storeId, itemId, f) {
  const v = (x) => (x === undefined ? null : x);
  await db().query(
    `UPDATE instagram_posts
        SET status = COALESCE($2, status),
            container_id = CASE WHEN $3::boolean THEN $4 ELSE container_id END,
            media_id = CASE WHEN $5::boolean THEN $6 ELSE media_id END,
            permalink = CASE WHEN $7::boolean THEN $8 ELSE permalink END,
            last_error = CASE WHEN $9::boolean THEN $10 ELSE last_error END,
            updated_at = now()
      WHERE item_id = $1`,
    [
      itemId,
      v(f.status),
      'containerId' in f,
      v(f.containerId),
      'mediaId' in f,
      v(f.mediaId),
      'permalink' in f,
      v(f.permalink),
      'lastError' in f,
      v(f.lastError),
    ],
  );
  return Items.findById(storeId, itemId);
}

export async function publishToInstagram(storeId, itemId, origin) {
  if (!instagramConfigured()) {
    throw new HttpError(409, 'La publicación automática en Instagram no está configurada. Usá "Compartir en Instagram".');
  }
  const current = await Items.findById(storeId, itemId);
  if (!current) throw new HttpError(404, 'Prenda no encontrada.');
  if (current.instagram.mediaId) return current; // already published

  // Take a lock so a double tap cannot publish twice.
  await db().query('INSERT INTO instagram_posts (item_id) VALUES ($1) ON CONFLICT (item_id) DO NOTHING', [itemId]);
  const { rows } = await db().query(
    `UPDATE instagram_posts SET status = 'publishing', attempts = attempts + 1, updated_at = now()
      WHERE item_id = $1 AND media_id IS NULL
        AND (status <> 'publishing' OR updated_at < now() - make_interval(secs => $2))
      RETURNING item_id`,
    [itemId, STALE_LOCK_MS / 1000],
  );
  if (!rows[0]) {
    const again = await Items.findById(storeId, itemId);
    if (again?.instagram.mediaId) return again;
    throw new HttpError(409, 'Ya se está publicando en Instagram. Esperá un momento.');
  }
  const item = await Items.findById(storeId, itemId);

  const igUser = config.instagram.userId;
  try {
    let containerId = item.instagram.containerId;

    if (containerId) {
      const { status_code: status } = await graph('GET', containerId, { fields: 'status_code' });
      if (status === 'PUBLISHED') {
        const post = await findPublishedByRef(item.ref);
        return save(storeId, item.id, {
          status: 'published',
          mediaId: post?.id || 'unknown',
          permalink: post?.permalink || null,
          lastError: null,
        });
      }
      if (status === 'EXPIRED' || status === 'ERROR') containerId = null;
    }

    if (!containerId) {
      const images = instagramImages(item, origin);
      if (images.some((url) => !url?.startsWith('https://'))) {
        throw new Error('Las fotos no tienen una URL pública. Configurá el almacenamiento de fotos (STORAGE_*) para publicar en Instagram.');
      }
      const created = await createContainer(igUser, images, instagramCaption(item));
      containerId = created.id;
      await save(storeId, item.id, { containerId });
    }

    await waitUntilFinished(containerId);
    const published = await graph('POST', `${igUser}/media_publish`, { creation_id: containerId });

    let permalink = null;
    try {
      ({ permalink = null } = await graph('GET', published.id, { fields: 'permalink' }));
    } catch {
      // The post exists; the link is a nice-to-have.
    }
    return save(storeId, item.id, { status: 'published', mediaId: published.id, permalink, lastError: null });
  } catch (error) {
    return save(storeId, item.id, { status: 'failed', lastError: String(error.message).slice(0, 300) });
  }
}

// The owner posted it through the phone's share sheet.
export async function markSharedManually(storeId, itemId) {
  const item = await Items.findById(storeId, itemId);
  if (!item) throw new HttpError(404, 'Prenda no encontrada.');
  await db().query('INSERT INTO instagram_posts (item_id) VALUES ($1) ON CONFLICT (item_id) DO NOTHING', [itemId]);
  const { rows } = await db().query(
    `UPDATE instagram_posts SET status = 'manual', last_error = NULL, updated_at = now()
      WHERE item_id = $1 AND media_id IS NULL RETURNING item_id`,
    [itemId],
  );
  if (!rows[0]) throw new HttpError(409, 'Esta prenda ya está publicada en Instagram.');
  return Items.findById(storeId, itemId);
}
