// Photo storage behind a tiny interface so the provider can change without
// touching routes:
//
//   savePhoto(buffer, mimeType) -> { provider, key, url, width, height }
//   photoUrls(photo, origin)    -> { original, card, large, instagram }
//
// Every upload is processed HERE, on our server (sharp):
//   - decoded and re-encoded as JPEG: anything that is not a real image is
//     refused, and EXIF metadata (GPS position, phone model) is dropped;
//   - rotated according to the phone's orientation flag;
//   - cut into the sizes the site and Instagram need. 4:5 is the tallest ratio
//     Instagram accepts for feed posts, and it gives the catalog a tidy grid.
//
// Drivers:
//   "s3"    any S3-compatible bucket (Neon Object Storage today; Cloudflare R2,
//           Supabase Storage or AWS S3 work by changing environment variables).
//           Used when STORAGE_BUCKET is set.
//   "local" files in api/uploads: development and tests only (free hosts erase
//           that folder on every deploy, and Instagram cannot fetch localhost).

import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DeleteObjectsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { config } from '../config.js';
import { HttpError } from '../middleware/errors.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = path.resolve(here, '../../uploads');

// Render's free instance has 512 MB: one image at a time, no cache.
sharp.cache(false);
sharp.concurrency(1);

// name → how to produce it. "original" keeps the photo's own ratio.
export const VARIANTS = {
  original: { width: 2000, height: 2000, fit: 'inside', quality: 85 },
  large: { width: 1200, height: 1500, fit: 'cover', quality: 82 },
  instagram: { width: 1080, height: 1350, fit: 'cover', quality: 88 },
  card: { width: 600, height: 750, fit: 'cover', quality: 78 },
};

export function activeDriver() {
  return config.storage.bucket ? 's3' : 'local';
}

// --- processing ----------------------------------------------------------------

export async function makeVariants(buffer) {
  let meta;
  try {
    // failOn 'error': truncated or fake files are refused instead of half-decoded.
    meta = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw new HttpError(400, 'No pudimos leer la foto. Probá con otra (JPG o PNG).', { fields: ['photo'] });
  }
  if (meta.format === 'heif') {
    throw new HttpError(400, 'Las fotos HEIC no se pueden leer todavía. Probá de nuevo desde la app (las convierte a JPG).', { fields: ['photo'] });
  }
  const out = {};
  for (const [name, v] of Object.entries(VARIANTS)) {
    const { data, info } = await sharp(buffer, { failOn: 'error' })
      .rotate() // honor the EXIF orientation, then drop all metadata
      .resize({
        width: v.width,
        height: v.height,
        fit: v.fit,
        // "attention" keeps the most interesting part (the garment) in the frame.
        position: v.fit === 'cover' ? sharp.strategy.attention : undefined,
        withoutEnlargement: v.fit === 'inside',
      })
      .flatten({ background: '#ffffff' }) // PNG transparency → white, not black
      .jpeg({ quality: v.quality, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    out[name] = { data, width: info.width, height: info.height };
  }
  return out;
}

// --- S3 driver ----------------------------------------------------------------

let client = null;
// Tests inject a fake client; production builds one from the environment.
export function setStorageClient(fake) {
  client = fake;
}
function s3() {
  if (!client) {
    client = new S3Client({
      endpoint: config.storage.endpoint || undefined,
      region: config.storage.region,
      forcePathStyle: true, // Neon and most S3-compatible stores need path-style URLs
      credentials: { accessKeyId: config.storage.accessKeyId, secretAccessKey: config.storage.secretAccessKey },
    });
  }
  return client;
}

const objectKey = (key, name) => `${key}/${name}.jpg`;

async function saveToBucket(variants) {
  const key = `items/${randomUUID()}`;
  const written = [];
  try {
    for (const [name, v] of Object.entries(variants)) {
      await s3().send(
        new PutObjectCommand({
          Bucket: config.storage.bucket,
          Key: objectKey(key, name),
          Body: v.data,
          ContentType: 'image/jpeg',
          // Keys never change (a new photo gets a new id), so browsers and any
          // CDN in front can keep them for a year.
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      written.push(objectKey(key, name));
    }
  } catch (error) {
    await removeObjects(written);
    console.error('Photo upload failed:', error.name || error.message);
    throw new HttpError(502, 'No se pudo guardar la foto. Probá de nuevo en un momento.');
  }
  return { provider: 's3', key, url: publicUrl(objectKey(key, 'original')) };
}

async function removeObjects(keys) {
  if (!keys.length) return;
  try {
    await s3().send(new DeleteObjectsCommand({ Bucket: config.storage.bucket, Delete: { Objects: keys.map((Key) => ({ Key })) } }));
  } catch {
    // best effort: an orphan file costs a few KB, never a broken garment
  }
}

function publicUrl(objectPath) {
  return `${config.storage.publicBaseUrl}/${objectPath}`;
}

// --- local driver ---------------------------------------------------------------

async function saveToDisk(variants) {
  const key = randomUUID();
  const dir = path.join(UPLOADS_DIR, key);
  await mkdir(dir, { recursive: true });
  for (const [name, v] of Object.entries(variants)) await writeFile(path.join(dir, `${name}.jpg`), v.data);
  return { provider: 'local', key, url: `/uploads/${key}/original.jpg` };
}

// --- public interface -------------------------------------------------------------

export async function savePhoto(buffer) {
  const variants = await makeVariants(buffer);
  const saved = activeDriver() === 's3' ? await saveToBucket(variants) : await saveToDisk(variants);
  return { ...saved, width: variants.original.width, height: variants.original.height };
}

// Removes a photo's files (used when creating the garment fails after upload).
export async function discardPhoto(photo) {
  if (photo?.provider === 's3') await removeObjects(Object.keys(VARIANTS).map((n) => objectKey(photo.key, n)));
}

export function photoUrls(photo, origin = '') {
  if (!photo) return null;
  // Demo items carry no real photo: clients draw a neutral illustration of the
  // garment type instead of a misleading generic picture.
  if (photo.provider === 'placeholder') {
    return { original: null, card: null, large: null, instagram: null, placeholder: true };
  }
  // Demo items with a stock sample photo (served by the website from
  // /samples/). Still flagged as placeholder so clients label them "Muestra".
  if (photo.provider === 'sample') {
    return { original: photo.url, card: photo.url, large: photo.url, instagram: photo.url, placeholder: true };
  }
  if (photo.provider === 's3') {
    const at = (name) => publicUrl(objectKey(photo.key, name));
    return { original: at('original'), card: at('card'), large: at('large'), instagram: at('instagram') };
  }
  const base = config.publicUrl || origin;
  // Older local photos were a single file ("<uuid>.jpg").
  if (photo.key.includes('.')) {
    const absolute = photo.url.startsWith('http') ? photo.url : `${base}${photo.url}`;
    return { original: absolute, card: absolute, large: absolute, instagram: absolute };
  }
  const at = (name) => `${base}/uploads/${photo.key}/${name}.jpg`;
  return { original: at('original'), card: at('card'), large: at('large'), instagram: at('instagram') };
}
