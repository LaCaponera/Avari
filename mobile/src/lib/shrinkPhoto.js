// Makes a photo small enough to upload fast before it leaves the phone:
// longest side 1600 px, JPEG at 82%. A 12 MP iPhone photo (3–5 MB) becomes
// about 300 KB, and the server's sizes (1080×1350 for Instagram, 1200×1500 on
// the website) still have enough pixels. Web version: shrinkPhoto.web.js.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const MAX_SIDE = 1600;
const QUALITY = 0.82;

// photo: { uri, mimeType, width?, height?, label } → same shape, smaller file.
export async function shrinkPhoto(photo) {
  if (photo.shrunk) return photo;
  try {
    const { width, height } = photo;
    const ctx = ImageManipulator.manipulate(photo.uri);
    if (width && height && Math.max(width, height) > MAX_SIDE) {
      ctx.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    }
    const image = await ctx.renderAsync();
    const out = await image.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
    return { ...photo, uri: out.uri, width: out.width, height: out.height, mimeType: 'image/jpeg', shrunk: true };
  } catch {
    return { ...photo, shrunk: true }; // the original still uploads, just slower
  }
}
