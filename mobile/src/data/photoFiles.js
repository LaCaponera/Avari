// Where a photo of a garment queued offline waits until it is uploaded.
// Phone: a file in the app's documents folder (the camera's temporary cache
// may be cleared by the OS). Web: see photoFiles.web.js.
import { Directory, File, Paths } from 'expo-file-system';

export async function keepPhotoForLater(uri, id) {
  const dir = new Directory(Paths.document, 'outbox');
  dir.create({ idempotent: true, intermediates: true });
  const target = new File(dir, `${id}.jpg`);
  await new File(uri).copy(target);
  return target.uri;
}

export async function photoExists(path) {
  try {
    return new File(path).exists;
  } catch {
    return true; // can't tell: let the upload try
  }
}

export async function deleteQueuedPhoto(path) {
  try {
    const f = new File(path);
    if (f.exists) f.delete();
  } catch {
    // best effort
  }
}
