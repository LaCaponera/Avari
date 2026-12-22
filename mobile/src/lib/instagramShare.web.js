// Web version of instagramShare.js (Safari on the owner's iPhone).
//   1. copy the caption to the clipboard
//   2. hand ALL the photos (1080×1350) to the iOS share sheet at once (Web
//      Share API with several files): the owner picks Instagram and gets the
//      whole carousel, then pastes the caption.
// The photos come from our own API (same origin), so the bucket's rules do not
// matter. Safari only opens the share sheet right after a tap: if preparing
// the photos took too long, a second button ("Compartir") opens it. If the
// browser cannot share files at all, the photos are saved one by one.
import * as Clipboard from 'expo-clipboard';
import { Alert } from './alert';
import { api } from './api';

async function loadFiles(item) {
  const photos = item.photos?.length ? item.photos : [{ id: item.photo?.id }];
  const withIds = photos.filter((p) => p.id);
  const blobs = await Promise.all(withIds.map((p) => api.photoFile(item.id, p.id)));
  return blobs.map((b, i) => new File([b], `${item.ref}-${i + 1}.jpg`, { type: 'image/jpeg' }));
}

function saveOneByOne(files) {
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

async function share(files) {
  try {
    await navigator.share({ files });
    return 'shared';
  } catch (err) {
    if (err?.name === 'AbortError') return 'closed'; // the owner closed the share sheet
    if (err?.name === 'NotAllowedError') return 'needs-tap';
    throw err;
  }
}

export async function shareToInstagram(item) {
  await Clipboard.setStringAsync(item.caption);
  const files = await loadFiles(item);
  if (!files.length) throw new Error('Esta prenda no tiene fotos para compartir.');
  if (!navigator.canShare?.({ files })) {
    saveOneByOne(files);
    Alert.alert('Fotos guardadas', `Se descargaron ${files.length} fotos y el texto quedó copiado. Abrí Instagram, elegilas en orden y pegá el texto.`);
    return;
  }
  const r = await share(files);
  if (r === 'needs-tap') {
    // The photos took a moment: Safari wants a fresh tap to open the sheet.
    Alert.alert('Fotos listas', `${files.length} foto${files.length === 1 ? '' : 's'} y el texto copiado. Tocá Compartir y elegí Instagram.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Compartir', onPress: () => share(files).catch(() => saveOneByOne(files)) },
    ]);
  }
}

export async function copyCaption(item) {
  await Clipboard.setStringAsync(item.caption);
}
