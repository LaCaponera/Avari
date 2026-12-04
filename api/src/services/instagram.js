// Direct publishing with the official Instagram API (Instagram Login).
// Docs: https://developers.facebook.com/docs/instagram-platform/content-publishing/
//
//   1. POST /{ig-user-id}/media          image_url + caption -> container id
//   2. GET  /{container-id}?fields=status_code              -> FINISHED
//   3. POST /{ig-user-id}/media_publish  creation_id         -> media id
//
// Retry safety: the container id is saved before publishing, and a saved
// mediaId means "already on Instagram". A retry therefore reuses the same
// item and, when possible, the same container, so it never creates a second
// product page nor (knowingly) a second post.
//
// What the official API cannot do: edit the caption of an existing post (the
// media update endpoint only accepts comment_enabled).

import { config, instagramConfigured } from '../config.js';
import { Item } from '../models/Item.js';
import { HttpError } from '../middleware/errors.js';
import { photoUrls } from './photos.js';
import { instagramCaption } from './text.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STALE_LOCK_MS = 5 * 60 * 1000;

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

async function save(itemId, fields) {
  const $set = { 'instagram.updatedAt': new Date() };
  for (const [k, v] of Object.entries(fields)) $set[`instagram.${k}`] = v;
  return Item.findByIdAndUpdate(itemId, { $set }, { new: true });
}

export async function publishToInstagram(itemId, origin) {
  if (!instagramConfigured()) {
    throw new HttpError(409, 'La publicación automática en Instagram no está configurada. Usá "Compartir en Instagram".');
  }

  // Take a lock so a double tap cannot publish twice.
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
  const item = await Item.findOneAndUpdate(
    {
      _id: itemId,
      archivedAt: null,
      'instagram.mediaId': null,
      $or: [{ 'instagram.status': { $ne: 'publishing' } }, { 'instagram.updatedAt': { $lt: staleBefore } }],
    },
    { $set: { 'instagram.status': 'publishing', 'instagram.updatedAt': new Date() }, $inc: { 'instagram.attempts': 1 } },
    { new: true },
  );

  if (!item) {
    const current = await Item.findById(itemId);
    if (!current) throw new HttpError(404, 'Prenda no encontrada.');
    if (current.instagram?.mediaId) return current; // already published
    throw new HttpError(409, 'Ya se está publicando en Instagram. Esperá un momento.');
  }

  const igUser = config.instagram.userId;
  try {
    let containerId = item.instagram.containerId;

    if (containerId) {
      const { status_code: status } = await graph('GET', containerId, { fields: 'status_code' });
      if (status === 'PUBLISHED') {
        const post = await findPublishedByRef(item.ref);
        return save(item._id, {
          status: 'published',
          mediaId: post?.id || 'unknown',
          permalink: post?.permalink || null,
          lastError: null,
        });
      }
      if (status === 'EXPIRED' || status === 'ERROR') containerId = null;
    }

    if (!containerId) {
      const imageUrl = photoUrls(item.photo, origin).instagram;
      if (!imageUrl.startsWith('https://')) {
        throw new Error('La foto no tiene una URL pública. Configurá Cloudinary para publicar en Instagram.');
      }
      const created = await graph('POST', `${igUser}/media`, { image_url: imageUrl, caption: instagramCaption(item) });
      containerId = created.id;
      await save(item._id, { containerId });
    }

    await waitUntilFinished(containerId);
    const published = await graph('POST', `${igUser}/media_publish`, { creation_id: containerId });

    let permalink = null;
    try {
      ({ permalink = null } = await graph('GET', published.id, { fields: 'permalink' }));
    } catch {
      // The post exists; the link is a nice-to-have.
    }
    return save(item._id, { status: 'published', mediaId: published.id, permalink, lastError: null });
  } catch (error) {
    return save(item._id, { status: 'failed', lastError: String(error.message).slice(0, 300) });
  }
}

// Daniel posted it himself through the share sheet.
export async function markSharedManually(itemId) {
  const item = await Item.findOneAndUpdate(
    { _id: itemId, 'instagram.mediaId': null },
    { $set: { 'instagram.status': 'manual', 'instagram.lastError': null, 'instagram.updatedAt': new Date() } },
    { new: true },
  );
  if (!item) throw new HttpError(409, 'Esta prenda ya está publicada en Instagram.');
  return item;
}
