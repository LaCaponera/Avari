// Multipart body for uploads. On the phone this is the platform FormData
// (expo/fetch reads photoPart()'s bytes() itself). The web build has its own
// version (form.web.js) because a browser needs Blobs; lib/api.js calls
// build() when present.
export function createForm() {
  return new FormData();
}
