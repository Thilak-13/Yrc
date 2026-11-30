# YRC Hackathon 2027 — Design

**Status:** Draft for approval · **Date:** 2026-11-29
**Full technical blueprint:** [`hackathon/BLUEPRINT.md`](../../../hackathon/BLUEPRINT.md). This design adopts the blueprint as written. It records only the decisions, deviations and priorities that sit on top of it.

## 1. Intent

The Youth Red Cross, Easwari Engineering College (YRC EEC) is hosting **YRC Hackathon 2027** as its flagship event:

- **Format:** a 24-hour hackathon held on **29–30 January 2027**.
- **Registration:** opens on **10 December 2026**.

The YRC website stays the main site. The hackathon gets its own self-contained platform, covering everything from registration and payment through judging to certificates. The two are linked and share one look, and the hackathon is clearly presented as being run by YRC.

## 2. Goals

1. Participants can find the event on the YRC site, sign in, form a team, pay, and receive a receipt, all without leaving the platform. **This has to be live on 10 Dec 2026.**
2. Organisers can run the event on the ground: problem-statement lock-in, QR check-in and meal redemption, timed submissions, blind judging, the live finale, and verifiable certificates.
3. The blueprint's invariants hold: no tracking, self-hosted data, and pricing computed on the server in paise.

## 3. Non-goals

- Redesigning the YRC website. The "level up design and animations" request is parked until the hackathon launch is safe.
- Running multiple events. The platform is built for YRC Hackathon 2027, though tracks, add-ons and rounds stay configurable.
- A native mobile app. The volunteer scanner is a PWA route.

## 4. Anti-goals (failure even if it "works")

- Missing the 10 Dec registration opening.
- Any mismatch between the price shown, the Razorpay amount and the invoice, or a team marked paid without a verified payment.
- Problem statements accepting more teams than their cap, or a QR code redeeming a meal twice.
- Participant personal data visible to judges in blind rounds, or kept after the 30-day purge.

## 5. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Separate app on a YRC subdomain, linked both ways** (e.g. `hackathon.yrceec.org.in`) | Simplest to deploy and isolate. The YRC site's hosting doesn't change. | **Chosen.** Matches "YRC site is the main thing, event is another thing, linked". |
| B. Same domain under `/hackathon` via reverse proxy | Tidier URL, but more moving parts and depends on how the YRC site is hosted. | Rejected for the 10 Dec timeline. Can be added later without code changes beyond `basePath`. |
| C. Rebuild the YRC site inside the hackathon app | Truly one site, but needless work, and the static site becomes harder for the club to edit. | Rejected. |

## 6. Decisions on top of the blueprint

**Repo layout**
- The Next.js app lives in `hackathon/` in this repo, independent of the static site at the repo root.
- Deployment target: one Indian-region VPS via Coolify v4, with `docker-compose.yml` from Phase 6, brought forward to Phase 3 so the launch can be deployed.

**Linking**
- **YRC site → hackathon:**
  - a "Hackathon 2027" item in every page's menu
  - a **Flagship Event** section on the home page with the name, dates, a countdown (to registration opening, then to event start) and a "Register" button
- **Hackathon → YRC site:** the header and footer carry the YRC logo, "Hosted by Youth Red Cross, EEC", and a link back to the YRC site.
- The hackathon URL is set in one place on each side (a JS constant on the static site, `NEXT_PUBLIC_APP_URL` in the app).

**Branding**
- YRC maroon (`#6a0815`, `#8b0c1e`), gold (`#ebd86e`), dark `#1a0104`, and the YRC logo, defined as Tailwind v4 `@theme` tokens.
- The font is self-hosted via `next/font/local`, using an OFL-licensed family whose files are committed to the repo.

**Versions**
- As in the blueprint (Node 26.13.1 LTS, Next.js ≥16.4.5, verified on npm 2026-11-29).
- *Deviation (builder's call):* Drizzle ORM is pinned to stable **0.45.x**, because Relations v2 exists only in the 1.0 release candidate. Relations are written to migrate cleanly to 1.0.

**Dev and test environment**
- Local development and tests run against PostgreSQL 16 and Redis, which are what this environment has.
- Production targets PostgreSQL 19 and Valkey 9.2.
- SQL stays within features common to both.

**Event config (seeded, editable later in `/admin`)**
- Event dates 29–30 Jan 2027, 24-hour duration, and registration opening 2026-12-10 00:00 IST.
- The registration close date, fees, tracks, team sizes, add-ons, GST % and problem statements are **placeholders until the organisers supply them**. The pricing engine reads them from the database, so changing them is data entry, not code.
- The 24-hour format means midnight-snack and overnight-boarding add-ons are seeded by default.

**Scope decisions from the organisers**
- *Certificates are not offered* (decided 30 Nov 2026). Stage 7 is the awards and the public winners page only; the blueprint's certificate tables, PDFs and `/verify` were removed.

**Accepted exceptions to the invariants**
- Razorpay's `checkout.js` must load from Razorpay's own servers.
- Google and GitHub sign-in briefly redirect to the provider and back.
- No other third-party scripts, fonts or trackers are allowed.

## 7. Delivery schedule

| Deadline | Phases (from the blueprint roadmap) |
|---|---|
| **Fri 4 Dec** | Phases 1–2: foundation, auth (GitHub, Google, Email OTP), RBAC, full schema, seed |
| **Tue 8 Dec** | Phase 3: landing page, team registration, cart, Razorpay checkout, webhook worker, PDF receipts; YRC site link + flagship section; deployable `docker-compose.yml` |
| **Thu 10 Dec** | Registration live |
| **Wed 20 Jan** | Phase 4: problem-statement locking, QR pass, `/scanner` |
| **Mon 25 Jan** | Phase 5: submissions, uploads, GitHub verification, blind judging, shortlisting |
| **Wed 27 Jan** | Phase 6: live finale, leaderboard, certificates, `/verify`, PII purge |

Each phase is committed and pushed to the session branch, and merged to `main` only on the user's go-ahead.

## 8. Needed from the organisers (blocks launch, not the build)

1. **Razorpay live account:** whose name the money goes to (college or registered body). KYC should start now.
2. A **VPS** in an Indian region and the **subdomain**.
3. **Google and GitHub OAuth apps**, and an **SMTP** sending account.
4. **Event content:** tracks, fees (per team or per member), team size, add-ons and prices, GST applicability, registration close date, prizes, schedule, FAQs and sponsors.

Until these arrive, the build uses Razorpay test mode, placeholder credentials and placeholder content.

## 9. Left to the builder

Internal code structure, component breakdown, test strategy within each phase, choice of OFL font, PDF library, and QR library, within the blueprint's no-external-CDN rule.
