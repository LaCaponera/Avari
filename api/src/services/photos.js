// Photo storage behind a tiny interface so the provider can change later
// (Cloudinary today; S3/R2 or another CDN tomorrow) without touching routes.
//
//   savePhoto(buffer, mimeType) -> { provider, key, url, width, height }
//   photoUrls(photo, origin)    -> { original, card, large, instagram }
//
// Driver "cloudinary" is used when CLOUDINARY_URL is set. Otherwise photos are
// written to api/uploads (fine for local development and tests, but Instagram
// cannot fetch them and most free hosts erase that folder on every deploy).

import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { v2 as cloudinary } from 'cloudinary';
import { config } from '../config.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = path.resolve(here, '../../uploads');

export function activeDriver() {
  return config.cloudinary.url ? 'cloudinary' : 'local';
}

if (activeDriver() === 'cloudinary') {
  // The SDK reads CLOUDINARY_URL from the environment by itself.
  cloudinary.config({ secure: true });
}

function uploadToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: config.cloudinary.folder,
        resource_type: 'image',
        // Store a normalized JPEG (iPhone photos may arrive as HEIC) and cap
        // the size so phones on slow connections load the catalog quickly.
        format: 'jpg',
        transformation: [{ width: 2000, height: 2000, crop: 'limit', quality: 'auto:good' }],
      },
      (error, result) => (error ? reject(error) : resolve(result)),
    );
    stream.end(buffer);
  });
}

export async function savePhoto(buffer, mimeType = 'image/jpeg') {
  if (activeDriver() === 'cloudinary') {
    const r = await uploadToCloudinary(buffer);
    return { provider: 'cloudinary', key: r.public_id, url: r.secure_url, width: r.width, height: r.height };
  }
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('heic') ? 'heic' : 'jpg';
  const fileName = `${randomUUID()}.${ext}`;
  await mkdir(UPLOADS_DIR, { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, fileName), buffer);
  return { provider: 'local', key: fileName, url: `/uploads/${fileName}` };
}

function cloudinaryVariant(publicId, width) {
  // 4:5 is the tallest ratio Instagram accepts for feed images, and it also
  // gives the catalog a tidy, uniform grid. g_auto keeps the garment centered.
  return cloudinary.url(publicId, {
    secure: true,
    format: 'jpg',
    transformation: [{ aspect_ratio: '4:5', crop: 'fill', gravity: 'auto', width, quality: 'auto' }],
  });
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
  if (photo.provider === 'cloudinary') {
    return {
      original: photo.url,
      card: cloudinaryVariant(photo.key, 600),
      large: cloudinaryVariant(photo.key, 1200),
      instagram: cloudinaryVariant(photo.key, 1080),
    };
  }
  const absolute = photo.url.startsWith('http') ? photo.url : `${config.publicUrl || origin}${photo.url}`;
  return { original: absolute, card: absolute, large: absolute, instagram: absolute };
}
