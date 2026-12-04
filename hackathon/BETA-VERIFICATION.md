# Beta preparation verification — 2026-12-01

## Local follow-up — 2026-12-02

### Completion pass (both sites)

Follow-up: the local suite now has **239 passing tests and 3 skipped real-Valkey tests**. Added regression coverage for requeuing payment emails after a committed payment and a failed notification attempt, plus Redis TLS/credential/database parsing. CI now supplies Valkey for the three store tests (persistence, simultaneous writes and invalid stored state). No remote CI result is available in this session. Docker build context excludes local databases, local credentials/tooling and development output. Development and production use separate output directories to prevent preview chunk replacement. Main-site CI now includes the existing desktop/mobile browser checks and saves screenshot evidence.

- Final full suite: **231 tests passed in 39 suites**, including real PostgreSQL integration tests. Finale tests cover server clock transitions, Q&A pause/resume, invalid controls, administrator access, stale revisions and conflicting writes. Retention tests cover the exact 30-day boundary, anonymisation, preservation of payment totals/admin access, session revocation, object-deletion failure/rollback and repeat runs.
- Typecheck, ESLint, worker bundle and the production app build pass. Build-only auth placeholders were provided for the final production build; deployment still requires real runtime configuration.
- Added `/admin/finale`, `/finale` and `/api/finale`. Timer/queue writes use atomic Valkey revision checks. No schema migration was introduced.
- Daily maintenance now removes uploaded artifacts and anonymises participants after the configured event end plus 30 days. The application preserves payment totals/references and anonymised results. Staff accounts, protected backups, provider records and logs need their own retention handling. Test this policy on a disposable deployment before production.
- The main static site's 22-page link/resource audit passes. Browser checks at 390px and 1280px cover the four main pages and a representative event detail page, resource loads, horizontal overflow, one main landmark, menu/Escape behavior, carousel pause and cabinet switching. Screenshots are in `../.site-preview/` (local, ignored).
- Finale component browser checks at both widths cover queue, countdown, disconnect warning and reconnection with a mocked live API. The preview bundles the real component with a stub server action. This does **not** prove a connected Valkey deployment. The existing local Next development server's HMR connection was unreliable, so it was not used as evidence of an end-to-end runtime pass.
- The main site uses compiled Tailwind CSS and local licensed fonts, and includes a dated upcoming-event timeline/calendar download. Office-bearer initials were explicitly approved for launch.

### Earlier baseline checks

- TypeScript and ESLint pass; generated `.local-demo` and `.local-tools` files are excluded from lint.
- All 219 tests in 36 suites pass, including the 113 database integration tests, using `npm run demo:test` against embedded PostgreSQL and a separate UTF-8 `hackathon_demo_test` database.
- The integration launcher no longer migrates or seeds the application demo database before testing. Existing demo data is preserved, including databases created with a legacy encoding.
- Production app build, worker/migration/seed bundles, database guard self-test and whitespace checks pass. The app build reports missing local authentication URL/secret configuration.
- Runtime remains Node 24.12.0. Supported-runtime CI, deployment, external payment/email services and physical-device acceptance remain unverified. This follow-up supersedes the earlier claim that database suites could not be run locally; it does not establish production readiness.

## Original verification

Source baseline: `28318ea3dfbdcf22d118beb6d6f92f379455a1bb`, with uncommitted beta changes. Existing camera lifecycle, team accessibility and scroll-region edits were preserved. Record the final release commit and remote CI URL before deployment.

| Check | Result |
| --- | --- |
| TypeScript / route generation | Passed |
| ESLint | Passed |
| Vitest | 100 passed; 113 integration tests skipped across 14 suites because no test database is configured |
| Destructive database guard self-test | Passed; missing/non-test/application database targets refused |
| Integration launcher without a database URL | Refused before running tests, as intended |
| Worker/migration/seed bundles | Passed; preserves `dist/worker.js`, `dist/migrate.js`, `dist/seed.js` |
| Next production build, default mode | Passed; missing local auth configuration produced warnings |
| Next production build, beta mode with build-only auth placeholders | Passed |
| Scanner component browser checks | Passed at 390×844 and 1280×900, using real components and mocked server actions |
| Browser scenarios | Confirmed scan, disconnect pauses input, reconnect, unconfirmed response, expired access; no mobile horizontal overflow |
| Git whitespace check | Passed |

Local runtime is Node 24.12.0, below the project's declared Node 26.13.1 minimum. CI is configured to repeat checks on the supported version, with real PostgreSQL and both Docker targets. No new dependency was added.

Browser screenshots are local build artifacts in `.next/beta-preview/mobile.png` and `.next/beta-preview/desktop.png`; the harness uses a system font in place of the Next font loader. Inspection prompted a smaller, wrapping mobile mode heading and a 16px manual input. This component harness does not validate Better Auth, real cameras, database concurrency or Razorpay. Unit tests cover timeout behavior, scanner server authorization and beta payment configuration. Existing database suites cover concurrent redemption, prices, caps and fulfilment, but were not executed here.

Docker, pnpm, PostgreSQL and Valkey executables/services are unavailable locally. SMTP, Razorpay, physical device installation/camera, complete participant/judging journeys, worker recovery, database backup/restore and clean-stack startup remain pending. Use the unchecked gates in [BETA.md](BETA.md); this is not a claim that the beta has been deployed or is ready for testers.
