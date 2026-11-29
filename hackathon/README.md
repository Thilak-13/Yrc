# YRC Hackathon 2027 — Platform

The self-contained registration, judging and certificate platform for **YRC Hackathon 2027** (29–30 Jan 2027), a flagship event of the Youth Red Cross, Easwari Engineering College. The main YRC website lives at the repository root; this app is deployed separately and linked from it.

- Architecture and invariants: [`BLUEPRINT.md`](./BLUEPRINT.md)
- Decisions and schedule: [`../docs/superpowers/specs/2026-11-29-yrc-hackathon-2027-design.md`](../docs/superpowers/specs/2026-11-29-yrc-hackathon-2027-design.md)

## Local development

Requires Node.js ≥ 26.13.1 in production (Next.js 16 also runs on Node 22 for local work), pnpm, PostgreSQL and a Redis-protocol server (Valkey or Redis).

```bash
cp .env.example .env.local     # then fill in BETTER_AUTH_SECRET and DATABASE_URL
pnpm install
pnpm db:migrate                # apply migrations in ./drizzle
pnpm db:seed                   # placeholder tracks, add-ons, problems, rounds (safe to re-run)
pnpm dev                       # http://localhost:3000
pnpm worker                    # second terminal: Razorpay events, receipt emails, stale-checkout sweep
```

Without SMTP credentials, development prints sign-in codes to the server console (`[dev-mailer] … OTP for …`). In production, if email can't be sent (SMTP missing or failing), code requests are refused with a clear message instead of a false "sent", and the admin dashboard shows a red warning.

Emails listed in `ADMIN_EMAILS` become `ADMIN` the first time they sign in.

Without Razorpay keys, development uses a **payment simulator** (clearly labelled on the checkout page) so the whole registration flow can be tested. Production never simulates: without keys, checkout shows "Payments open soon". Set `ALLOW_EARLY_REGISTRATION=true` to test registration before 10 Dec.

## Credentials you can add later

Everything below is optional during development. Add it to `.env.local` (or the server's environment) when available, with no code changes needed:

| Feature | Variables | Until then |
|---|---|---|
| GitHub / Google sign-in | `GITHUB_CLIENT_*`, `GOOGLE_CLIENT_*` | Buttons are hidden; email OTP works |
| Email delivery | `SMTP_*` | Codes printed to the dev console |
| Payments | `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_*` | Use Razorpay **test** keys (no KYC needed) |
| File storage | `S3_*` (RustFS) | Upload features disabled |

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Run, build, serve |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | TypeScript, ESLint, Vitest unit tests |
| `pnpm test:int` | Unit + database integration tests (needs a disposable `TEST_DATABASE_URL`; defaults to local `hackathon_test`) |
| `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:studio` | Drizzle migrations and browser |
| `pnpm db:seed` | Idempotent seed of placeholder event data (`src/db/seed-data.ts`) |

## Deployment

See [`DEPLOY.md`](./DEPLOY.md) (Coolify v4 + `docker-compose.yml`).
