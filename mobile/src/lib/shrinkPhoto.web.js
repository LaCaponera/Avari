// Web version of shrinkPhoto.js (Safari on the owner's iPhone). In the browser
// the picker hands over the original file (3–5 MB), so this matters even more
// here. Draws the photo on a canvas at most 1600 px on its longest side
// (honoring the EXIF orientation) and exports a JPEG at 82%.
export const MAX_SIDE = 1600;
const QUALITY = 0.82;

export async function shrinkPhoto(photo) {
  if (photo.shrunk) return photo;
  try {
    const blob = await (await fetch(photo.uri)).blob();
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && blob.type === 'image/jpeg' && blob.size < 700_000) {
      bitmap.close?.();
      return { ...photo, width: bitmap.width, height: bitmap.height, shrunk: true };
    }
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const out = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    if (!out) return { ...photo, shrunk: true };
    return { ...photo, uri: URL.createObjectURL(out), width, height, mimeType: 'image/jpeg', shrunk: true };
  } catch {
    return { ...photo, shrunk: true }; // the original still uploads, just slower
  }
}
