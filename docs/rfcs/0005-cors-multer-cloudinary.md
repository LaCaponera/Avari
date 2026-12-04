# RFC 0005 — [DEPENDENCY RFC] `cors`, `multer`, `cloudinary`

**Status:** Accepted · **Scope:** `api/` runtime

## `cors` 2.8.6
- **Need:** answer CORS preflights correctly for an explicit origin allowlist with credentials.
- **Custom?** Possible (~30 lines), but preflight edge cases (Vary, allowed
  headers echo, credentials + origin rules) are easy to get wrong, and `cors`
  is 2 tiny dependencies maintained by the Express team. We pass it an
  **allowlist function**: never `*`, never reflect an unknown origin.
- **Audit:** 0 vulnerabilities.

## `multer` 2.5.0
- **Need:** parse the multipart upload of one garment photo.
- **Custom?** Multipart parsing is a classic source of DoS bugs; not something to hand-roll.
- **Known CVEs:** CVE-2025-47935 and CVE-2025-47944 (DoS, fixed in 2.0.0),
  CVE-2025-48997 (fixed in 2.0.1) and CVE-2025-7338 (fixed in 2.0.2). We run
  2.5.0, so all are fixed. We also limit uploads to one file of up to 15 MB and 20 fields, with an image MIME allowlist,
  and keep the file in memory only until it is sent to Cloudinary.
- **Audit:** 0 vulnerabilities.

## `cloudinary` 2.11.0
- **Need:** store photos and produce the 4:5 crops for the web and Instagram
  (the free Render disk is wiped on every deploy).
- **Custom?** We could call Cloudinary's REST API with `fetch` and a signed
  request; the SDK does the signing correctly and has 1 dependency.
- **Secret isolation:** `CLOUDINARY_URL` lives only on the server; the phone
  uploads to *our* API, never to Cloudinary directly.
- **Audit:** 0 vulnerabilities. Without `CLOUDINARY_URL`, photos fall back to local disk (development).

## Decision
All three accepted.
