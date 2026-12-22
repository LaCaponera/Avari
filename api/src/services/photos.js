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
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DeleteObjectsCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { config } from '../config.js';
import { HttpError } from '../middleware/errors.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = path.resolve(here, '../../uploads');

// Render's free instance has 512 MB: no cache, one thread per pipeline. The
// big decode happens once per photo (see makeVariants).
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
  // Step 1, one big decode: the phone photo (up to 12 MP) is rotated, its
  // transparency turned white, and brought down to at most 2000 px, kept as
  // raw pixels (no quality lost to an extra JPEG round).
  const { data: pixels, info: baseInfo } = await sharp(buffer, { failOn: 'error' })
    .rotate() // honor the EXIF orientation, then drop all metadata
    .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }) // PNG transparency → white, not black
    .raw()
    .toBuffer({ resolveWithObject: true });
  const base = { raw: { width: baseInfo.width, height: baseInfo.height, channels: baseInfo.channels } };
  // Step 2: the four sizes at the same time from that small copy. Each one is
  // light (≤ 2000 px), so in parallel it takes about as long as the biggest
  // one instead of the sum, and memory stays well inside the free plan.
  const made = await Promise.all(
    Object.entries(VARIANTS).map(async ([name, v]) => {
      const { data, info } = await sharp(pixels, base)
        .resize({
          width: v.width,
          height: v.height,
          fit: v.fit,
          // "attention" keeps the most interesting part (the garment) in the frame.
          position: v.fit === 'cover' ? sharp.strategy.attention : undefined,
          withoutEnlargement: v.fit === 'inside',
        })
        .jpeg({ quality: v.quality, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      return [name, { data, width: info.width, height: info.height }];
    }),
  );
  return Object.fromEntries(made);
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
    // All four files go up at once; if one fails, the others are removed.
    const results = await Promise.allSettled(Object.entries(variants).map(async ([name, v]) => {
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
    }));
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) throw failed.reason;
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
  await Promise.all(Object.entries(variants).map(([name, v]) => writeFile(path.join(dir, `${name}.jpg`), v.data)));
  return { provider: 'local', key, url: `/uploads/${key}/original.jpg` };
}

// --- public interface -------------------------------------------------------------

export async function savePhoto(buffer) {
  const variants = await makeVariants(buffer);
  const saved = activeDriver() === 's3' ? await saveToBucket(variants) : await saveToDisk(variants);
  return { ...saved, width: variants.original.width, height: variants.original.height };
}

// The bytes of one stored size of a photo, or null if there is no such file
// (demo photos, a file the bucket lost). Lets the owner app share the whole
// carousel to Instagram from its own origin, whatever the bucket's CORS rules.
export async function readVariant(photo, name) {
  if (!photo || !VARIANTS[name]) return null;
  try {
    if (photo.provider === 's3') {
      const out = await s3().send(new GetObjectCommand({ Bucket: config.storage.bucket, Key: objectKey(photo.key, name) }));
      return Buffer.from(await out.Body.transformToByteArray());
    }
    if (photo.provider === 'local') {
      // Older local photos were a single file ("<uuid>.jpg").
      const file = photo.key.includes('.') ? path.join(UPLOADS_DIR, path.basename(photo.key)) : path.join(UPLOADS_DIR, path.basename(photo.key), `${name}.jpg`);
      return await readFile(file);
    }
  } catch {
    return null;
  }
  return null;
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
