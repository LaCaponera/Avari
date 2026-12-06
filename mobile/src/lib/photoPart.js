// A photo as a multipart form part.
//
// Since SDK 52 Expo replaces the global fetch with expo/fetch, which does not
// accept React Native's classic `{ uri, name, type }` parts ("Unsupported
// FormDataPart implementation"). It accepts anything with `bytes()`, and
// reads `name` (→ filename, which multer needs to treat it as a file) and
// `type` (→ content-type, which our upload filter checks). expo-file-system's
// File gives us the bytes straight from disk.
import { File } from 'expo-file-system';

export function photoPart(uri, name = 'prenda.jpg', type = 'image/jpeg') {
  const file = new File(uri);
  return { name, type: type || 'image/jpeg', bytes: () => file.bytes() };
}
