// Assisted Instagram publishing (works in Expo Go, no Meta permissions):
//   1. copy the generated caption to the clipboard
//   2. download the 4:5 photo prepared by the server
//   3. open the iOS share sheet so the owner picks Instagram > Feed and pastes.
// iOS does not let apps pre-fill an Instagram caption, so pasting is the one
// manual step left. Nothing is typed twice.
import * as Clipboard from 'expo-clipboard';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

async function downloadPhoto(url, ref) {
  const dir = new Directory(Paths.cache, 'instagram');
  if (!dir.exists) dir.create();
  const target = new File(dir, `${ref}.jpg`);
  if (target.exists) target.delete();
  return File.downloadFileAsync(url, target);
}

export async function shareToInstagram(item) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Este dispositivo no permite compartir archivos.');
  }
  await Clipboard.setStringAsync(item.caption);
  const file = await downloadPhoto(item.photo.instagram, item.ref);
  await Sharing.shareAsync(file.uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' });
}

export async function copyCaption(item) {
  await Clipboard.setStringAsync(item.caption);
}
