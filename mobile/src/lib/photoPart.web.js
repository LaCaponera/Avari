// Web version of photoPart.js. A browser's FormData needs a real Blob at
// append() time, but reading a queued photo from IndexedDB is async. So the
// part is a marker that createForm() (lib/form.web.js) turns into a Blob when
// the request is built, right before fetch.
export function photoPart(uri, name = 'prenda.jpg', type = 'image/jpeg') {
  return { photoUri: uri, name, type: type || 'image/jpeg' };
}
