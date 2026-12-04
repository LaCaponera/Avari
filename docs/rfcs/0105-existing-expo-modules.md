# RFC 0105 — [DEPENDENCY RFC] Expo modules already in use (retroactive review)

**Status:** Accepted · **Scope:** `mobile/`

| Package | Why | OS permissions / scope | Notes |
|---|---|---|---|
| `expo-secure-store` 58.0.3 | Session token + local-data key in Keychain / Keystore | None (app's own keychain items) | `WHEN_UNLOCKED_THIS_DEVICE_ONLY`: not readable while locked, not in backups, not moved to a new phone |
| `expo-image-picker` 58.0.10 | **Hardware API:** camera and photo library for garment photos | **CAMERA** (runtime prompt with our Spanish text in `app.json`); photo library (system picker); legacy storage permissions only on Android ≤ 12 (`maxSdkVersion=32`); microphone explicitly **disabled** | Permission is requested only when the owner taps *Tomar foto*. We ask for `exif: false`, so GPS coordinates in photo metadata are not read or uploaded |
| `expo-file-system` 58.0.15 | Keep a queued garment's photo until it is uploaded; download the 4:5 photo for sharing | None (app sandbox) | Queued photos live in the app's documents folder and are deleted after upload |
| `expo-sharing` 58.0.24 | Open the share sheet (Instagram assisted publishing) | None | The user picks the target app |
| `expo-clipboard` 58.0.4 | Copy the Instagram caption | None | Only the public caption is copied, never customer data |

All are Expo-maintained and included in Expo Go. `npm audit` reports no
findings in any of them.
