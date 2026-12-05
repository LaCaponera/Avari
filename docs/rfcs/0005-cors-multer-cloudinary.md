# RFC 0005 — [DEPENDENCY RFC] `cors`, `multer` (`cloudinary` removed, see RFC 0007)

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
  and keep the file in memory only until it is processed and sent to the photo bucket.
- **Audit:** 0 vulnerabilities.

## `cloudinary` 2.11.0 — removed (2026-12-05)
Cloudinary does not serve Nicaragua. Replaced by an S3-compatible bucket plus our own resizing: RFC 0007.

## Decision
`cors` and `multer` accepted.
