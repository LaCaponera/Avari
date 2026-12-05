# RFC 0109 — [DEPENDENCY RFC] Guided camera, haptics, brand fonts and splash

**Status:** Accepted · **Scope:** `mobile/` · **Date:** 2026-12-05

## Need

The owner photographs every garment. With the system camera (via
`expo-image-picker`) each photo came out with a different framing. The website
and Instagram crop to 4:5, so a garment centred badly could lose its sleeves.
He also asked for front, back and label photos. The app should also look like
the same brand as the website.

## Packages (versions from `expo/bundledNativeModules.json`, SDK 58)

| Package | Why | OS permissions / native scope | Data it can reach |
|---|---|---|---|
| `expo-camera` ~58.0.14 | **Hardware API:** our own camera screen (`components/GuidedCamera.js`): a 3:4 preview matching the sensor, the 4:5 web crop shaded, and the sequence front → back → label → detail | **CAMERA** (runtime prompt with our Spanish text); `microphonePermission: false`, `recordAudioAndroid: false` (no `RECORD_AUDIO`) | Only the frames the owner shoots. Photos are taken with `exif: false`; the server strips metadata again |
| `expo-haptics` ~58.0.8 | Touch feedback on actions that change data (sale, publish, photo, selection) | Android `VIBRATE` (normal permission, no prompt); nothing on iOS | None |
| `expo-font` ~58.0.12 | Loads the website's serif (Gambetta, `assets/fonts/*.ttf`) for titles | None | None |
| `expo-splash-screen` ~58.0.15 | Red AVARI splash until the session and fonts are ready (no blank frame) | None | None |

All four are maintained by Expo and included in Expo Go, so the app still
runs from a QR code without a custom build.

## Alternatives considered

- **Keep `expo-image-picker` for the camera.** It can't draw a guide frame
  or run a sequence. It stays in the app for choosing photos from the gallery.
- **`react-native-vision-camera`.** More powerful, but not in Expo Go, so it
  would need a custom development build. We don't need its frame processors.
- **A gesture library for swipe-to-confirm.** We use `PanResponder` and
  `Animated` from React Native core (`components/SlideToConfirm.js`, about 80
  lines), in line with constitution §6.
- **`Text.defaultProps` for a global font.** Removed for function components
  in React 19. Only titles use the serif; body text keeps the phone's own font,
  which reads best at small sizes.

## Font licence

Gambetta is from the Indian Type Foundry and is distributed by Fontshare
under the ITF Free Font License, which allows commercial use and embedding
in apps. The website already self-hosts the same font as `.woff2`. For the
app it was converted to `.ttf` without changing the glyphs, because React
Native can't load `.woff2`.

## `npm audit`

`npm audit --omit=dev` reports no new findings: the same 3 moderate findings
covered by RFC 0108 (`minimatch` in build tooling), and none in these packages.

## Permissions summary for the store owner

The camera is requested the first time he opens the guided camera. If he
says no, the screen explains why it's needed and links to Settings. The
microphone is never requested.
