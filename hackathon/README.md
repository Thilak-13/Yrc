# YRC Hackathon 2027 — Platform

The self-contained registration, submission and judging platform for **YRC Hackathon 2027** (29–30 Jan 2027), a flagship event of the Youth Red Cross, Easwari Engineering College. The main YRC website lives at the repository root; this app is deployed separately and linked from it.

- Architecture and invariants: [`BLUEPRINT.md`](./BLUEPRINT.md)
- Decisions and schedule: [`../docs/superpowers/specs/2026-11-29-yrc-hackathon-2027-design.md`](../docs/superpowers/specs/2026-11-29-yrc-hackathon-2027-design.md)
- Who does what, step by step: [`../docs/user-journeys.md`](../docs/user-journeys.md)

## What it does

| Stage | For | Where |
|---|---|---|
| Landing, registration, invites, add-on cart, Razorpay, receipts | Teams | `/`, `/dashboard`, `/join/<code>`, `/dashboard/checkout` |
| Problem statements and the idea abstract (Round 1) | Teams | `/dashboard/problems`, `/dashboard/abstract` |
| QR pass, gate check-in, meals | Teams, volunteers | `/dashboard/pass`, `/scanner` |
| Build rounds: repository (checked at the freeze), demo, deck, video and code uploads | Teams | `/dashboard/submissions` |
| Blind judging with rubric scorepads | Judges, mentors | `/judge` |
| Shortlisting with normalised scores, result emails | Organisers | `/admin/judging` |
| Awards and the public winners page | Organisers, everyone | `/admin/results`, `/winners` |
| Shared pitch order, pitch/Q&A countdown and pause/resume | Organisers, audience | `/admin/finale`, `/finale` |
| Event setup, people and roles, live numbers, CSV exports | Organisers | `/admin`, `/admin/setup`, `/admin/people` |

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
| File storage | `S3_*` (RustFS) | Teams submit links; file uploads switch on once set |
| Repository checks at scale | `GITHUB_TOKEN` | 60 GitHub checks an hour (fine for small events) |

## Scripts

Development writes to `.next-dev`; production builds use `.next`, so a build does not replace an open development preview's chunks. Next.js may add both generated type directories to `tsconfig.json`.

Set `TEST_VALKEY_URL` to a disposable Valkey/Redis service when running tests to include the finale store's real Lua concurrency checks. These tests use random key prefixes and remove only their own key; they never flush a database. Without that URL, the three Valkey tests are skipped. CI supplies a Valkey service and runs them alongside the PostgreSQL tests.

| Command | Purpose |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Run, build, serve |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | TypeScript, ESLint, Vitest unit tests |
| `pnpm test:int` | Unit + database integration tests (requires an explicit disposable `TEST_DATABASE_URL` ending in `_test`, distinct from the application DB) |
| `npm run demo:test` | Run all tests using the isolated embedded PostgreSQL tool in `.local-tools`; creates a disposable UTF-8 `hackathon_demo_test` database and leaves the demo database untouched |
| `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:studio` | Drizzle migrations and browser |
| `pnpm db:seed` | Idempotent seed of placeholder event data (`src/db/seed-data.ts`) |

For beta configuration, tester steps and release acceptance gates, see [BETA.md](BETA.md). The installable volunteer scanner requires internet; every redemption is confirmed centrally.

## Deployment

See [`DEPLOY.md`](./DEPLOY.md) (Coolify v4 + `docker-compose.yml`).

The maintenance worker anonymises participant records daily once 30 days have elapsed after the configured event end. It removes uploaded submission files and receipt PDFs before clearing their keys, revokes participant sessions and linked accounts, and clears profiles, dietary details, abstracts, project links and private judging notes. Payment amounts, transaction references, team codes, awards and scores remain. Organiser/staff accounts remain available. Backups, SMTP provider records and server logs need a separate operator retention policy. Storage failures retry; they never count as completed deletion. Run the worker continuously and keep the event end date accurate.

The finale uses a Valkey key (`yrc27:finale`) for shared state. Persist Valkey volumes as configured in Docker Compose. Paid finalists can be queued once each; queues can be replaced before starting or after finishing. Public displays poll every two seconds and use server time. A connection warning means their state may be outdated. Judging and normalised standings remain in `/judge` and `/admin/judging`; publish awards explicitly from Results.
