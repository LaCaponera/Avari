# RFC 0002 — [DEPENDENCY RFC] `bcryptjs`

**Status:** Accepted · **Scope:** `api/` runtime · **Version:** 3.0.3

## Need
Hash the owner password (the course allows Argon2 or bcrypt).

## Alternatives
- **Custom hashing (SHA-256 + salt):** fast hashes are exactly what makes offline
  cracking cheap. Never write your own. Rejected.
- **`argon2`:** stronger in theory (memory-hard), but a native addon: it needs
  prebuilt binaries per platform and Node version. Our team develops on Windows and deploys on Linux. Rejected for portability.
- **`bcrypt` (native):** same native-build problem.
- **Node's built-in `crypto.scrypt`:** a solid option without dependencies; we kept bcrypt because the
  course names it explicitly and the format embeds cost and salt.

## Security footprint
- `npm audit`: 0. **Zero dependencies**, pure JavaScript.
- Cost 12 (~250 ms per hash): slows brute force; the login rate limit does the rest.
- A dummy hash is compared when the email does not exist, so response time
  does not reveal which emails have accounts.

## Decision
Accepted with cost 12 (`repos/users.js`, `BCRYPT_COST`).
