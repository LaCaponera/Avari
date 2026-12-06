# Instagram API spike: publish one real photo from code

> **Superseded (2026-12-06):** Meta no longer lets new apps use "API setup with
> Instagram Login". Follow `docs/INSTAGRAM.md` (Unified login, graph.facebook.com).

**Goal:** prove, before building on it, that our code can publish a feed post
with the official Instagram API (Instagram API with Instagram Login).

**Timebox:** 3 hours of work, and no later than Wednesday Dec 2, 12:00.
If it isn't working by then, Friday's demo uses **assisted sharing** (already
built), and direct publishing moves to after the presentation. The data model
does not change either way.

> Use a **test Instagram professional account you own**, not Avari's account.
> The API has no sandbox: anything published is a real public post.

## What the official docs say (checked 2026-12-01)

| Need | Supported? | Notes |
|---|---|---|
| Create a new post | Yes | `POST /{ig-id}/media` (image_url + caption) → `POST /{ig-id}/media_publish` |
| Edit an existing caption | **No** | The media update endpoint only accepts `comment_enabled` |
| Detect a sale closed by DM | Not practical | Needs messaging permissions + webhooks, and DMs are unstructured |

- Permissions: `instagram_business_basic` + `instagram_business_content_publish`.
- **Standard Access is enough** when the app serves only accounts you own or
  manage. No App Review, no Business Verification.
- The image must be a **JPEG on a public URL**: Meta downloads it with cURL.
  Cloudinary provides that URL.
- 100 API-published posts per 24 h. A container expires if it isn't published within 24 h.
- Long-lived tokens last 60 days and can be refreshed.

Sources: developers.facebook.com/docs/instagram-platform/content-publishing,
/reference/instagram-media, /overview, /webhooks.

## Requirements

1. A test Instagram account switched to **Professional** (Creator or Business).
   Instagram app → Settings → Account type and tools.
2. A Meta developer account at https://developers.facebook.com.
3. A Cloudinary account (free) and one JPEG photo uploaded there.

## Steps

### 1. Create the Meta app (≈20 min)

1. developers.facebook.com → My Apps → **Create app** → choose a Business use case.
2. Add the **Instagram** product, then **API setup with Instagram business login**.
3. Under *App roles → Roles*, add your test account as an **Instagram Tester**.
   Accept the invite in Instagram (Settings → Website permissions → Apps and
   websites → Tester invites). The exact menu names may differ slightly.
4. In *API setup with Instagram business login → Generate access tokens*, add
   the test account. **The account owner logs in themselves.** Copy the token.

### 2. Prepare a public 4:5 JPEG (≈5 min)

Upload a photo to Cloudinary and build a URL with the same transformation the
API uses:

```
https://res.cloudinary.com/<cloud>/image/upload/ar_4:5,c_fill,g_auto,w_1080,q_auto/<public_id>.jpg
```

Open the URL in a private browser window. It must load without logging in.

### 3. Run the four calls (PowerShell)

```powershell
$token = "PASTE_TOKEN"
$v = "v27.0"
$me = Invoke-RestMethod "https://graph.instagram.com/$v/me?fields=user_id,username&access_token=$token"
$me
```

Expected: your test username and a `user_id`. Use `user_id` as the IG id. If
step 4 complains about the id, try the `id` field instead.

```powershell
$ig = $me.user_id
$image = "https://res.cloudinary.com/<cloud>/image/upload/ar_4:5,c_fill,g_auto,w_1080,q_auto/<public_id>.jpg"
$container = Invoke-RestMethod -Method Post "https://graph.instagram.com/$v/$ig/media" -Body @{ image_url = $image; caption = "Prueba Avari · Ref. AV-000"; access_token = $token }
$container.id
```

```powershell
Invoke-RestMethod "https://graph.instagram.com/$v/$($container.id)?fields=status_code&access_token=$token"
```

Repeat until `status_code` is `FINISHED` (usually immediate for images).

```powershell
$post = Invoke-RestMethod -Method Post "https://graph.instagram.com/$v/$ig/media_publish" -Body @{ creation_id = $container.id; access_token = $token }
$post.id
Invoke-RestMethod "https://graph.instagram.com/$v/$($post.id)?fields=permalink&access_token=$token"
```

**Success:** the post appears on the test account with the photo and caption,
and you have the media id and permalink.

### 4. Try it through Avari (≈10 min)

Put the values in `api/.env` and restart the API:

```
IG_USER_ID=<user_id from step 3>
IG_ACCESS_TOKEN=<token>
CLOUDINARY_URL=<from Cloudinary>
```

The mobile app now shows **Publicar también en Instagram** on *Nueva prenda*.
Publish a garment and check the post.

## Exit criteria: switch to assisted sharing if

- after 3 hours you don't have a token that includes `instagram_business_content_publish`, or
- `media_publish` fails with a permissions error you can't explain, or
- it is Wednesday 12:00.

## Moving to Avari's real account (Thursday, with Daniel)

1. Add Avari's account as an Instagram Tester. Daniel accepts the invite from his phone.
2. Daniel logs in himself in *Generate access tokens*. Nobody else needs his password.
3. Replace `IG_USER_ID` and `IG_ACCESS_TOKEN` in the hosting dashboard.
4. Write down the token's expiry date (60 days). To refresh it before it expires
   (verify the endpoint in the current docs first):
   `GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=<token>`

## Common errors

| Symptom | Likely cause |
|---|---|
| "Only photo or video can be accepted as media type" / image download error | URL not public, not JPEG, or redirects |
| Aspect ratio error | Image taller than 4:5. Use the `ar_4:5,c_fill` URL |
| Permissions error on `media_publish` | Token generated without `instagram_business_content_publish` |
| Token invalid after a while | Short-lived token (1 h). Generate a long-lived one in the dashboard |
