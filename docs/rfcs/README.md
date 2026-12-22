# Dependency RFCs

Every third-party package in `api/` and `mobile/` needs an accepted
**[DEPENDENCY RFC]** (see `CLAUDE.md` §6 and `mobile/CLAUDE.md` §6).
An RFC answers: what problem it solves, why custom code is not better, its
security footprint (`npm audit`, known CVEs, transitive dependencies, and for
mobile the OS permissions and data it can reach), and the decision.

Audit snapshot (2026-12-04): `api/` **0 vulnerabilities** (`npm audit`, prod and
dev). `mobile/` **3 moderate**, all in Expo's build tooling: see RFC 0108.

| # | Package | Where | Decision |
|---|---|---|---|
| [0001](0001-pg.md) | `pg` 8.23 | API runtime | Accepted |
| [0002](0002-bcryptjs.md) | `bcryptjs` 3.0 | API runtime | Accepted (over `argon2`) |
| [0003](0003-jsonwebtoken.md) | `jsonwebtoken` 9.0 | API runtime | Accepted, algorithm pinned |
| [0004](0004-custom-security-middleware.md) | *(none)*: `helmet`, `express-rate-limit`, `cookie-parser`, `csurf` | API | **Rejected in favor of custom middleware** |
| [0005](0005-cors-multer-cloudinary.md) | `cors` 2.8, `multer` 2.5 (`cloudinary` removed) | API runtime | Accepted |
| [0007](0007-s3-client-and-sharp.md) | `@aws-sdk/client-s3` 3, `sharp` 0.35 | API runtime | Accepted (replaces Cloudinary) |
| [0006](0006-test-tooling.md) | `@electric-sql/pglite`, `@apidevtools/swagger-parser`, `supertest` | API dev only | Accepted |
| [0101](0101-expo-sqlite.md) | `expo-sqlite` 58.0 | Mobile | Accepted (without SQLCipher) |
| [0102](0102-noble-ciphers.md) | `@noble/ciphers` 2.4 | Mobile | Accepted |
| [0103](0103-expo-crypto.md) | `expo-crypto` 58.0 | Mobile | Accepted |
| [0104](0104-netinfo.md) | `@react-native-community/netinfo` 12.0.1 | Mobile | Accepted |
| [0105](0105-existing-expo-modules.md) | `expo-secure-store`, `expo-image-picker`, `expo-file-system`, `expo-sharing`, `expo-clipboard` | Mobile | Accepted (retroactive) |
| [0109](0109-camera-haptics-fonts-splash.md) | `expo-camera`, `expo-haptics`, `expo-font`, `expo-splash-screen` | Mobile | Accepted |
| [0110](0110-react-native-web.md) | `react-native-web` (owner app in Safari at `/app`) | Mobile + API | Accepted |
| [0111](0111-image-manipulator.md) | `expo-image-manipulator` (shrink photos before upload) | Mobile | Accepted |
| [0108](0108-mobile-audit-exception.md) | `minimatch` via `@expo/fingerprint` | Mobile tooling | Risk accepted |

Template: copy any RFC, keep the headings.
