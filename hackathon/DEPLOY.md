# Deploying YRC Hackathon 2027

One VPS in an Indian region (Mumbai, Bengaluru or Chennai), running **Coolify v4**, deploys `hackathon/docker-compose.yml`:

| Service | What it is |
|---|---|
| `web` | Next.js app on port 3000 (Coolify adds HTTPS) |
| `worker` | BullMQ worker: Razorpay events, receipt emails, abandoned-checkout sweep |
| `migrate` | Runs database migrations, then exits, before `web`/`worker` start |
| `postgres` | PostgreSQL 19 |
| `valkey` | Valkey 9.2 (rate limits, session cache, job queue) |
| `rustfs` | S3-compatible storage for Phase 5 uploads (opt-in `storage` profile) |

## 1. Server and DNS
1. Create the VPS and install Coolify v4. **Do not expose Coolify's dashboard port publicly**: firewall it and reach it over SSH tunnel or Tailscale.
2. Point the subdomain (e.g. `hackathon.yrceec.org.in`) at the VPS.
3. On the YRC website, set `HACKATHON_URL` at the top of the hackathon block in `app.js` if the address differs.

## 2. Environment (Coolify → your app → Environment Variables)
Required: `NEXT_PUBLIC_APP_URL` (e.g. `https://hackathon.yrceec.org.in`), `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `POSTGRES_PASSWORD`, `QR_SIGNING_SECRET` (`openssl rand -hex 32`), `ADMIN_EMAILS`.

Required before registration opens: `SMTP_*` (sign-in codes are emailed; while email isn't working, code requests are refused and the admin dashboard shows a red warning, so check it after deploying), and Razorpay: `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.

Optional: `S3_*` for submission uploads (see section 6). The beta uses submission links (GitHub, Drive, YouTube).

Optional: `GOOGLE_CLIENT_*`, `GITHUB_CLIENT_*` (their buttons appear once set); `GITHUB_TOKEN`, a fine-grained token with public-repository read access, which raises GitHub's limit for repository checks from 60 to 5,000 an hour (worth it above ~50 teams).

**Client IP (sign-in rate limits).** Limits are per visitor IP. Behind Coolify's own proxy the default works. If the domain is proxied through **Cloudflare**, set `CLIENT_IP_HEADERS=cf-connecting-ip`; behind any other chain of proxies, list them in `TRUSTED_PROXIES` (IPs or CIDR ranges). If the IP can't be worked out, Better Auth logs a warning and puts **everyone in one shared limit** (only 15 code emails a minute site-wide), so check the logs for that warning after deploying.

`NEXT_PUBLIC_*` values are baked in at build time, so **redeploy after changing them**.

## 3. First deploy
For a fresh database, build, migrate and seed before starting the web server:
```bash
docker compose build
docker compose up -d postgres valkey
docker compose run --rm migrate
docker compose run --rm --no-deps worker node dist/seed.js
docker compose up -d web worker
docker compose ps
docker compose logs --tail=100 web worker
```
Seeding inserts missing defaults and preserves organiser edits. Never reset volumes to update an existing event.

For the beta, set `NEXT_PUBLIC_BETA_MODE=true` at build and runtime and use only `rzp_test_` credentials. Follow [BETA.md](BETA.md) for acceptance gates, tester instructions, backups and rollback. Installation requires HTTPS; the scanner remains online and confirms every redemption with the central server.
Sign in with an `ADMIN_EMAILS` address to get the admin role. Then:
- **Event setup** (`/admin/setup`): replace the placeholder dates, tracks, fees, add-ons, problem statements and rounds.
- **People** (`/admin/people`): after volunteers, judges and mentors sign in once, give them their role here.

## 4. Razorpay
1. Dashboard → Account & Settings → API Keys. Start with **Test Mode** keys and switch to Live after KYC.
2. Dashboard → Webhooks → add `https://<your-domain>/api/webhooks/razorpay`, with a secret (= `RAZORPAY_WEBHOOK_SECRET`), and events `payment.captured`, `order.paid`, `payment.failed`.
3. Make a test payment and confirm the team shows **Paid** and the receipt downloads.

## 5. OAuth callback URLs
- Google: `https://<your-domain>/api/auth/callback/google`
- GitHub: `https://<your-domain>/api/auth/callback/github`

## 6. File storage (RustFS)
Teams upload pitch decks (PDF, 25 MB), demo videos (300 MB) and code archives (100 MB) **straight from the browser to storage** with short-lived signed links, so large files never pass through the app.
1. Start the bundled RustFS with the compose profile `storage` (or use any S3-compatible service), and give it a public domain in Coolify, e.g. `https://storage.yourdomain.in` → port 9000.
2. Set `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` (RustFS uses them as its root keys), `S3_ENDPOINT=http://rustfs:9000`, `S3_PUBLIC_ENDPOINT=https://storage.yourdomain.in` and `S3_BUCKET`.
3. Create the bucket, and allow uploads from the app's domain with this CORS rule (RustFS console, or `aws s3api put-bucket-cors`):
```json
{ "CORSRules": [{ "AllowedOrigins": ["https://<your-domain>"], "AllowedMethods": ["PUT", "GET", "HEAD"], "AllowedHeaders": ["*"], "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3000 }] }
```
4. Upload a test deck from **Submissions** while a round is open; the organiser's judge view should show it inline.

Keep the bucket **private**: viewing links are signed and expire after 15 minutes.

## 7. Event day and after
- **Rounds** open and close on the server clock (Event setup → rounds). Round 1 is the idea abstract; later rounds take a repository, demo, deck, video and notes.
- **Repository checks**: the worker records each repository's latest commit a couple of minutes after its round closes. Judges review the code at exactly that commit; a commit dated after the deadline is flagged.
- **Judging** (`/judge`): a round opens for judging when its submissions close. Blind rounds show team codes, never names or colleges.
- **Shortlist** (`/admin/judging`): rank by average or by normalised score (corrects for harsh or generous judges), choose how many go through, publish. Teams that entered are emailed their result; publishing again with a new cut-off is safe.
- **Results** (`/admin/results`): add awards and publish them to `/winners` at the closing ceremony. Hiding them again is one click.

## Backups
Back up the `pgdata` volume daily (Coolify has scheduled PostgreSQL backups). Orders and receipts live only in this database.
