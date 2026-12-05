# RFC 0007 — [DEPENDENCY RFC] `@aws-sdk/client-s3`, `sharp` (replace `cloudinary`)

**Status:** Accepted (2026-12-05) · **Scope:** `api/` runtime

## Why the change
Cloudinary refuses sign-ups from Nicaragua ("our services currently are not
available in your country"). Bypassing it with a VPN would break its terms and
risk losing every photo. Photos now go to an **S3-compatible bucket**: Neon
Object Storage (same account as the database, 5 GB free, region Ohio), with
Cloudflare R2, Supabase Storage or AWS S3 as drop-in alternatives (only the
`STORAGE_*` variables change).

Cloudinary also *transformed* images (4:5 crops). A bucket only stores files,
so the API now makes the sizes itself, at upload time.

## `@aws-sdk/client-s3` 3.x
- **Need:** put and delete objects in an S3-compatible bucket (SigV4 signing).
- **Custom?** Signing S3 requests by hand (canonical request, HMAC chain) is
  error-prone security code. The official SDK is modular: only the S3 client is installed.
- **Footprint:** official AWS package; `npm audit` 0. Credentials only on the
  server (`STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY`).

## `sharp` 0.35
- **Need:** decode the upload, apply the phone's orientation, cut 4:5 sizes
  (card 600×750, large 1200×1500, Instagram 1080×1350) and the original (≤2000 px), encode JPEG.
- **Alternatives:** `jimp` (pure JS) is several times slower and uses much more
  memory: risky on Render's 512 MB free instance. Doing it on the phone would
  trust the client for something the website and Instagram depend on.
- **Security wins:** every upload is **decoded** (`failOn: 'error'`), so a file
  that only pretends to be a JPEG is refused (400); the re-encode **drops all
  EXIF metadata** (GPS position, phone model). Both are tested.
- **Footprint:** native libvips with prebuilt binaries for Linux (Render) and
  Windows; no build tools needed. `npm audit` 0. `sharp.cache(false)` and
  concurrency 1 keep memory low.
- **Known limit:** prebuilt binaries cannot decode HEIC (HEVC licensing). The
  app asks iOS for JPEG (`preferredAssetRepresentationMode: Compatible`); a
  HEIC that still arrives gets a clear 400 message.

## Removed
`cloudinary` 2.11 (and its transitive dependencies).

## Decision
Accepted. Only `src/services/photos.js` imports them.
