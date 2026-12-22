# RFC 0111 — [DEPENDENCY RFC] Shrink photos on the phone before uploading

**Status:** Accepted · **Scope:** `mobile/` · **Date:** 2026-12-21

## Need

The owner started loading his real drop and publishing was too slow: every
garment carries 3 to 6 photos and each one left the phone at full size
(3–5 MB from a 12 MP iPhone camera) over mobile data. The server only keeps
sizes up to 2000 px (1080×1350 for Instagram, 1200×1500 on the website), so
most of those bytes were thrown away after a long upload.

## Package (version from `expo/bundledNativeModules.json`, SDK 58)

| Package | Why | OS permissions / native scope | Data it can reach |
|---|---|---|---|
| `expo-image-manipulator` ~58.0.16 | `lib/shrinkPhoto.js`: resizes each photo to 1600 px on its longest side and saves it as JPEG at 82% (about 300 KB) right after it is shot or picked | None | Only the photo file it is given, in the app's own cache |

Maintained by Expo and included in Expo Go, so the app still runs from a QR
code without a custom build.

## Web version

In Safari (owner app at `/app`, RFC 0110) the same function is
`lib/shrinkPhoto.web.js`, written with the browser's own `createImageBitmap`
and `<canvas>`: no package.

## Alternatives considered

- **Lower `quality` in the camera and picker.** Only changes JPEG quality,
  not the 12 MP size, and the browser picker ignores it.
- **Resize on the server only.** The slow part is the upload itself; the
  server now also makes the four sizes in parallel, but that does not help
  the phone's connection.
- **A third-party resizer.** Not in Expo Go.

## `npm audit`

No new findings (same 3 moderate build-tooling findings covered by RFC 0108).
