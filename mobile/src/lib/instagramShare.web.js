// Web version of instagramShare.js (Safari on the owner's iPhone).
//   1. copy the caption to the clipboard
//   2. hand the 4:5 photo to the iOS share sheet (Web Share API with files),
//      where the owner picks Instagram and pastes the caption.
// If the browser cannot share files, the photo opens in a new tab to save it.
import * as Clipboard from 'expo-clipboard';

export async function shareToInstagram(item) {
  await Clipboard.setStringAsync(item.caption);
  const url = item.photo.instagram;
  try {
    const blob = await (await fetch(url)).blob();
    const file = new File([blob], `${item.ref}.jpg`, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
  } catch (err) {
    if (err?.name === 'AbortError') return; // the owner closed the share sheet
  }
  window.open(url, '_blank', 'noopener');
}

export async function copyCaption(item) {
  await Clipboard.setStringAsync(item.caption);
}
