// Web version of photoFiles.js. A photo picked in the browser is a blob: or
// data: URL that dies when the page closes, so a garment queued offline keeps
// its photos as Blobs in IndexedDB, addressed as "idb:<id>".
import { idb } from './idb.web';

const PREFIX = 'idb:';

export async function keepPhotoForLater(uri, id) {
  const blob = await (await fetch(uri)).blob();
  await idb.put('photos', id, blob);
  return PREFIX + id;
}

export async function readPhoto(uri) {
  if (uri.startsWith(PREFIX)) {
    const blob = await idb.get('photos', uri.slice(PREFIX.length));
    if (!blob) throw Object.assign(new Error('La foto guardada ya no está en este navegador.'), { status: 410 });
    return blob;
  }
  return (await fetch(uri)).blob();
}

export async function photoExists(path) {
  if (!path?.startsWith(PREFIX)) return true; // a live blob/data URL: let the upload try
  return Boolean(await idb.get('photos', path.slice(PREFIX.length)).catch(() => null));
}

export async function deleteQueuedPhoto(path) {
  if (path?.startsWith(PREFIX)) await idb.del('photos', path.slice(PREFIX.length)).catch(() => {});
}
