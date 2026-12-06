# Instagram: connecting direct publishing (2026-12-06)

Supersedes the setup part of `instagram-spike.md`. Meta changed the setup:
**new apps can no longer use "API setup with Instagram Login"**. They use
**"API setup with Unified login"**, on `graph.facebook.com`. The publishing
calls are the same, so our code only needed the host (`IG_GRAPH_HOST`).

## Two ways to post

| | Assisted (works today) | Direct (this guide) |
|---|---|---|
| How | App downloads the 4:5 photo, copies the caption, opens the share sheet → Instagram | One tap in the app; the API posts it |
| Photos | Cover only | Carousel with every photo (up to 10), cover first |
| Needs | Nothing | Meta app + token + photos on a **public** URL (STORAGE_* bucket) |

## What the owner of the Instagram account does

1. **Professional account.** Instagram → Settings → Account type and tools →
   switch to Professional (Creator or Business). Free. Use a test account
   first: anything the API publishes is a real public post.
2. **Business portfolio.** business.facebook.com → create a portfolio (free).
   The Unified login tab only appears for apps owned by a business portfolio.
3. **Meta app.** developers.facebook.com → My Apps → Create app → owned by that
   portfolio → use case **Manage messaging & content on Instagram**.
4. **Use cases → Manage messaging & content on Instagram → Customize →
   API setup with Unified login.**
   - Step 1: Create new configuration → Use this configuration. Redirect URL:
     any HTTPS URL you control (the Render URL once deployed).
   - Step 2: Add account → invite the Instagram professional account as
     **Instagram Tester**. Test users are not supported: use a real account.
5. **Accept the invite** on instagram.com (web): Settings → Website
   permissions → Apps and websites → Tester invites.
6. **Generate token** and log in with the Instagram account. **The token is
   shown only once.** Paste it straight into `api/.env` (and later Render):
   never into a chat, a commit or a screenshot.

Standard Access (automatic) is enough for accounts with a role on the app:
no App Review needed for the store's own account.

## api/.env

```
IG_ACCESS_TOKEN=<pasted, never shared>
IG_GRAPH_HOST=https://graph.facebook.com
IG_API_VERSION=v27.0
IG_USER_ID=<from the check below>
# Photos must be public for Meta to download them:
STORAGE_ENDPOINT=...  STORAGE_REGION=...  STORAGE_BUCKET=...
STORAGE_ACCESS_KEY_ID=...  STORAGE_SECRET_ACCESS_KEY=...
```

Then:

```
npm run instagram:check --prefix api
```

It prints the account (`@username → IG_USER_ID=…`), checks that IG_USER_ID
matches and that photo storage is set. It never prints the token and never
publishes. `npm run dev:memory` reads `api/.env` too (the demo login stays
demo/demo), so direct publishing can be tried before deploying.

## Limits and maintenance
- 100 API posts per 24 h. Captions can't be edited through the API.
- Whether the token expires depends on the configuration (the App Dashboard
  shows it). It also stops working if the account leaves the portfolio. When
  it fails, generate a new one and replace `IG_ACCESS_TOKEN`.
