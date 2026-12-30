# Put it online

Cairnway runs on any host with Node.js 22 or newer. Only two settings are required in production:

| Name | Value |
| --- | --- |
| `SESSION_SECRET` | A long random value. Changing it signs everyone out. |
| `BASE_URL` | The site's address, such as `https://cairnway.example`, with no slash at the end. |

Make a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Vercel

1. Import the repository. Leave **Root Directory** empty and **Framework Preset** on *Other*. `vercel.json` has the rest.
2. Under **Settings → Environment Variables**, add `SESSION_SECRET` and `BASE_URL`.
3. Install [Upstash Redis](https://vercel.com/marketplace/upstash/upstash-kv) from the Marketplace and connect it to the project. It adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` for you.
4. Redeploy, then open `/api/status`. `"durable": true` means accounts are being kept.

Vercel gives each server a temporary disk. Without step 3 the site still works, but accounts disappear when a server restarts, and every page says it is a demo.

**Resume files.** Reviews are kept in the store. The PDFs themselves need [Cloudinary](https://cloudinary.com) (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`), or they last only until the server restarts.

**Two servers at once.** Each person's data is saved as one snapshot. If the same person changes two things on two devices in the same second, the later save wins.

## A host with a disk

```bash
npm ci --omit=dev
NODE_ENV=production DB_PATH=/data/cairnway.db UPLOAD_DIR=/data/uploads npm start
```

Set `SESSION_SECRET` and `BASE_URL` as well, and serve the site over HTTPS. Sign-in cookies need it. Back up `/data`.

## Optional features

**Google sign-in.** In the Google Cloud console, add `<BASE_URL>/auth/google/callback` as an authorised redirect URI, then set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

**Email.** Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS`. With Gmail, use `smtp.gmail.com`, port `587`, and an [App Password](https://support.google.com/accounts/answer/185833), which needs 2-Step Verification. Changing your Google password cancels old App Passwords, so make a new one afterwards.

**AI advice.** Set any of `GEMINI_API_KEY`, `OPENAI_API_KEY` or `HUGGINGFACE_API_KEY`. The first that answers is used. Resume and portfolio text is then sent to that provider.

**Portfolio check.** Set `FIRECRAWL_API_KEY`.

**Administration.** Set `ADMIN_EMAIL`. That account gets the page once its address is confirmed, by an emailed link or by Google.
