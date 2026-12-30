# Put it online

Cairnway runs on any host with Node.js 22 or 24. Only two settings are required in production:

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
3. Deploy. The site works now, as a demo: each account lives in the browser that made it.
4. Connect a database, below, so people can sign in from any device.

### Connect a database

Upstash has a [free plan](https://upstash.com/pricing/redis), and you can use it without the Vercel Marketplace.

1. Sign in at [console.upstash.com](https://console.upstash.com). On the **Redis** tab press **Create Database**, give it a name, pick the region nearest your visitors, then choose the free plan.
2. Open the database and find its **REST** values. Leave **Read-Only Token** switched off.
3. In Vercel, under **Settings → Environment Variables**, add both of these for Production:

| Name | Value |
| --- | --- |
| `KV_REST_API_URL` | The address that starts with `https://` and ends with `.upstash.io` |
| `KV_REST_API_TOKEN` | The long token beside it |

4. Redeploy. New settings only reach a new deployment.
5. Open `/api/status` on your site. `"durable": true` means the site has just saved something to the database. If anything is wrong, `"problem"` says what to change.

Accounts made during the demo stay behind in their browsers, so sign up once more.

**Resume files.** Reviews are kept in the store. The PDFs themselves need [Cloudinary](https://cloudinary.com) (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`), or they last only until the server restarts.

**Two servers at once.** Each person's data is saved as one snapshot. If the same person changes two things on two devices in the same second, the later save wins.

## A host with a disk

```bash
npm ci --omit=dev
NODE_ENV=production DB_PATH=/data/cairnway.db UPLOAD_DIR=/data/uploads npm start
```

Set `SESSION_SECRET` and `BASE_URL` as well, and serve the site over HTTPS. Sign-in cookies need it. Back up `/data`.

## Optional features

### Google sign-in

It needs the database first.

1. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, check that `BASE_URL` is your site's real address, and redeploy.
2. Open `/api/status` and copy the address after `"googleCallback"`.
3. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), open your OAuth client and paste it under **Authorised redirect URIs**. Save, and allow a few minutes.

**Error 400: redirect_uri_mismatch** means that the address in step 3 differs from the one in step 2. Google compares every character, including `https` and a slash at the end. A new site address needs a new entry.

### The rest

**Email.** Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS`. With Gmail, use `smtp.gmail.com`, port `587`, and an [App Password](https://support.google.com/accounts/answer/185833), which needs 2-Step Verification. Changing your Google password cancels old App Passwords, so make a new one afterwards.

**AI advice.** Set any of `GEMINI_API_KEY`, `OPENAI_API_KEY` or `HUGGINGFACE_API_KEY`. The first that answers is used. Resume and portfolio text is then sent to that provider.

**Portfolio check.** Set `FIRECRAWL_API_KEY`.

**Administration.** Set `ADMIN_EMAIL`. That account gets the page once its address is confirmed, by an emailed link or by Google.
