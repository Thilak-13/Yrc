# Connected scanner beta release

Release base: `28318ea3dfbdcf22d118beb6d6f92f379455a1bb` plus the beta changes in this working tree. Record the final commit SHA and CI run before release; this document is not deployment approval or evidence of a live rehearsal.

## Configuration and bootstrap

- Use a separate HTTPS beta URL, database and volumes. Invite 5–10 teams plus volunteers, judges and organisers through the shared URL; normal email sign-in applies.
- Set `NEXT_PUBLIC_BETA_MODE=true` at **build and runtime**, the public URL, auth/QR secrets, admin emails, SMTP and Razorpay **test** credentials. A beta without `rzp_test_` keys disables checkout, including the development simulator. Never supply live credentials.
- Leave OAuth and S3 credentials blank. Use public repository, deck and video links. Use tester inboxes and dummy profile details; the beta database is disposable.
- Follow the ordered build → infrastructure → migrate → seed → web/worker commands in [DEPLOY.md](DEPLOY.md). Seed inserts missing defaults; it preserves organiser edits and counters.
- Set a short beta event/registration window in Event setup, offer both pricing models, low-stock add-ons, capped problems and short submission rounds. `ALLOW_EARLY_REGISTRATION=true` can open registration before its configured start; the closing date still applies.
- Give staff roles through People after their first sign-in. Verify proxy client-IP settings and worker connectivity before inviting testers.

## Cycle acceptance checklist

Record date, release SHA, tester, device/browser, expected/actual result and screenshot/log reference for every check. Unchecked items are pending, not passed.

### Cycle 1: repeatable startup

- [ ] On supported Node 26.13.1 and pinned pnpm 10.28.0: typecheck, lint, `node --test scripts/test-database.test.mjs`, unit tests, app build and worker build pass.
- [ ] Set an explicit disposable `TEST_DATABASE_URL` ending `_test`, distinct from `DATABASE_URL`, and run `pnpm test:int`. These tests **drop schemas**. Check logs confirm integration suites ran rather than skipped.
- [ ] Both Docker targets build; clean-volume migration and seed succeed; web and worker start. Re-running the seed preserves edited names, prices, dates, stock and problem counts.

### Cycle 2: connected PWA

- [ ] Volunteer/admin opens `/scanner`; participant and unauthenticated visitors cannot scan or obtain counts.
- [ ] Android Chrome/desktop supported browser installs the scanner; iPhone Safari → Share → Add to Home Screen works. Icon, standalone launch and camera/manual input work on real devices over HTTPS.
- [ ] Scan a paid pass: only a confirmed server response shows success. Two phones scan the same entitlement simultaneously: one succeeds, the other reports already redeemed.
- [ ] Counts reflect server activity within the next successful 10-second refresh while visible; focus/reconnect refreshes them. Check last-sync time and stale/offline messaging.
- [ ] Disconnect before a scan: inputs pause. Drop a response after a server write: outcome is unconfirmed; reconnect and retry the same pass to see the authoritative redemption, without a second fulfilment.
- [ ] Exercise slow/hung requests, 15-second timeout, expired session, removed staff role, background/foreground, app restart, camera denial and manual fallback. No automatic replay of scans occurs.
- [ ] After deploying another release, close/reopen or refresh the installed scanner. Updated UI loads, sessions behave correctly and central redemption records remain intact. No service-worker cache or offline queue is installed.

### Cycle 3: full beta journey

- [ ] Email code delivered; wrong, expired and repeatedly requested codes handled correctly. Team invitations, duplicate membership and leader-only actions work.
- [ ] Test both pricing models and limited stock; displayed and charged amounts agree. Failed payment releases stock; repeated payment notifications fulfil once; receipts are visible only to authorised users.
- [ ] Capped problems cannot oversubscribe. Paid leaders can lock abstracts; submission links save before deadlines, and closed rounds refuse edits.
- [ ] Individual passes resolve correctly. All seven scanner modes enforce purchases and gate prerequisites; dietary preferences and shirt sizes appear correctly. Duplicate scans show the original redemption.
- [ ] Blind judging hides identities; mentor/judge permissions, shortlist publication, awards and consent-controlled winners behave correctly.
- [ ] Restart the worker with pending work: jobs resume, receipt/payment fulfilment is not duplicated, and failed jobs/logs remain inspectable.
- [ ] SMTP delivery, Razorpay test checkout/webhooks, repository checks and physical cameras pass on the HTTPS beta environment.

## Tester instructions

1. Open the shared beta link, sign in with your tester email, create/join a team and fill dummy participant details.
2. Complete a Razorpay **test** payment, download the receipt and show your individual pass.
3. Choose a problem, submit an abstract and save repository/deck/video links during the configured windows.
4. Staff: sign in after an admin assigns your role. Open Scanner and expand installation instructions. Installation opens the scanner; sign-in may use a browser page outside its scope.
5. Keep Wi-Fi/mobile data connected. Wait for confirmation before admitting someone or handing out an item. For an unconfirmed scan, reconnect and scan the same pass again; never assume it failed.
6. Report the page, time, device/browser and reproduction steps. Exclude OTPs, secrets and full pass tokens from reports.

## Operations, backup and rollback

- Inspect `docker compose ps` and `docker compose logs --tail=100 web worker`. Check sign-in, root page, paid journey, scanner counts and worker job processing after each deployment. Container health alone does not prove integration health.
- Before deploying, record current Git SHA/image tags and take a backup on the VPS: `docker compose exec -T postgres pg_dump -U hackuser -d hackathon -Fc > beta-before-release.dump`. Protect the backup as participant data. Rehearse `pg_restore` into a separate disposable database before relying on it.
- For this release there is no new DB migration. Roll back by redeploying the recorded previous application/worker image tags while preserving PostgreSQL and Valkey volumes. Do not restore an old database over newer payments or scans. If database recovery is necessary, stop writes, restore into a separate database, reconcile records, then change the connection deliberately.
- After testing, export needed issue evidence, stop the beta, and have the operator remove only the explicitly identified beta database, volumes and protected backups. Check resource names first; never use blanket volume deletion against the production stack.

## Known limits and release gate

- Internet is required. Central writes are authoritative; displayed totals are polled, not instant push updates. On an unavailable network, the installed website may not launch and already-open scanning pauses.
- The URL is shared, not allowlisted. No indexing is a crawler instruction, not access control.
- Offline redemption, push notifications, native app stores and file-storage provisioning are outside this beta.
- The worker runs the 30-day participant anonymisation job after the configured event end. It removes uploaded files and receipt PDFs and revokes participant sessions; keep the beta end date accurate. Operator cleanup is still required for backups, mail-provider records and logs. Rehearse retention against disposable data before public release.
- No beta deployment has been performed. Docker/PostgreSQL, external-service and physical-device checks remain release gates until their evidence is recorded. Do not invite testers with unresolved wrong-payment, unauthorised-access, lost-submission or duplicate-redemption defects.
