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

Optional: `GOOGLE_CLIENT_*`, `GITHUB_CLIENT_*` (their buttons appear once set).

**Client IP (sign-in rate limits).** Limits are per visitor IP. Behind Coolify's own proxy the default works. If the domain is proxied through **Cloudflare**, set `CLIENT_IP_HEADERS=cf-connecting-ip`; behind any other chain of proxies, list them in `TRUSTED_PROXIES` (IPs or CIDR ranges). If the IP can't be worked out, Better Auth logs a warning and puts **everyone in one shared limit** (only 15 code emails a minute site-wide), so check the logs for that warning after deploying.

`NEXT_PUBLIC_*` values are baked in at build time, so **redeploy after changing them**.

## 3. First deploy
Deploy the compose stack, then load the placeholder event data once:
```bash
docker compose exec worker node dist/seed.js
```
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

## Backups
Back up the `pgdata` volume daily (Coolify has scheduled PostgreSQL backups). Orders and receipts live only in this database.
