# YRC Hackathon 2027: user journeys

How each kind of person moves through the platform, what they see at each step, and the gaps this pass closed. Routes are relative to the hackathon site (`hackathon/`).

## People

| Who | Wants to | Signs in as |
|---|---|---|
| **Visitor** | Understand the event and decide to register | (not signed in) |
| **Team lead** | Register a team, pay, pick a problem, submit the idea | Participant |
| **Invited member** | Join their lead's team and get their own pass | Participant |
| **Volunteer** | Check people in and hand out meals and T-shirts | Volunteer |
| **Judge / mentor** | Score entries round by round (mentors read them) | Judge / Mentor |
| **Organiser** | Set the event up, give roles, watch numbers | Admin |

## Team lead

```mermaid
flowchart LR
  A[YRC website<br/>Flagship Event] --> B[Hackathon landing<br/>tracks · fees · schedule]
  B --> C[Sign in<br/>emailed code]
  C --> D[Create team<br/>track + members]
  D --> E[Invite link + emails<br/>to members]
  D --> F[Checkout<br/>add-ons · Razorpay]
  F --> G[Paid: receipt<br/>+ everyone emailed]
  G --> H[Choose problem<br/>statement]
  H --> I[Submit idea<br/>abstract]
  G --> J[QR pass]
  J --> K[Event day<br/>gate · meals]
  I --> L[Round 1 result<br/>by email + dashboard]
  K --> M[Build rounds<br/>repo · demo · deck · video]
  L --> M
  M --> N[Finalists<br/>emailed]
  N --> O[Winners page]
  O --> P[Certificates<br/>download · verify · LinkedIn]
```

| Step | Screen | Deadline shown | Next action offered |
|---|---|---|---|
| Discover | `/` | Registration opens / closes | Register your team |
| Sign in | `/login` | | Email code (GitHub / Google once configured) |
| Create team | `/dashboard/team/new` | Registration closes | Register team |
| Invite | `/dashboard` (team card) | | Copy link · Share on WhatsApp |
| Pay | `/dashboard/checkout` | Registration closes | Pay (receipt PDF afterwards) |
| Problem | `/dashboard/problems` | Round 1 closes | Lock a problem |
| Abstract | `/dashboard/abstract` | Round 1 closes | Save draft · Lock & submit |
| Pass | `/dashboard/pass` | Event starts | Show at gate and food counter |
| Build rounds | `/dashboard/submissions` | Each round closes (to the minute) | Save entry · upload deck, video or code |
| Results | email · `/dashboard` | | Through to the next round, or a thank-you |
| Winners | `/winners` | Closing ceremony | See the winners |
| Certificates | `/dashboard` | | Download · Verify · Add to LinkedIn |

The dashboard's **journey tracker** shows these steps with done / current / upcoming state, the deadline for each, and a single button for whatever comes next.

## Invited member

```mermaid
flowchart LR
  A[Invite email or<br/>WhatsApp link] --> B[/join/CODE<br/>team name + lead/]
  B -->|not signed in| C[Sign in<br/>returns to the link]
  C --> D{Listed by email?}
  D -->|yes| E[Already on the team]
  D -->|no| F[Join form<br/>code pre-filled]
  F --> E
  E --> G[Edit my details<br/>food · T-shirt · phone]
  E --> H[Waits for lead to pay]
  H --> I[Registration confirmed email]
  I --> J[QR pass]
```

## Volunteer

```mermaid
flowchart LR
  A[Organiser asks them<br/>to sign in once] --> B[Admin: People<br/>set Volunteer]
  B --> C[/scanner/]
  C --> D[Pick mode:<br/>gate · lunch · …]
  D --> E[Scan pass or<br/>type short code]
  E --> F[Green / amber / red<br/>with food preference]
```

## Judge / mentor

```mermaid
flowchart LR
  A[Organiser gives<br/>Judge or Mentor role] --> B[/judge<br/>rounds + progress/]
  B --> C{Round closed?}
  C -->|not yet| D[Opens for judging<br/>when submissions close]
  C -->|yes| E[Queue<br/>to score · scored]
  E --> F[Entry: abstract, or<br/>repo at the freeze,<br/>deck, video, demo]
  F --> G[Rubric scorepad<br/>live total · private notes]
  G -->|Save & next| E
```

Blind rounds show a team code, the problem statement and the work, never names or colleges. Mentors can read every entry; only judges score.

## Organiser

```mermaid
flowchart LR
  A[Deploy · ADMIN_EMAILS] --> B[Sign in → /admin]
  B --> C[Event setup<br/>dates · tracks · fees<br/>add-ons · problems · rounds]
  B --> D[People<br/>volunteers · judges]
  B --> E[Live ops<br/>money · check-ins · catering]
  E --> F[CSV exports]
  B --> G{Email working?}
  G -->|no| H[Red warning:<br/>sign-in codes can't be sent]
  B --> I[Shortlist<br/>average or normalised<br/>advance top N]
  I --> J[Teams emailed<br/>their result]
  B --> K[Results<br/>awards → publish]
  K --> L[Certificates<br/>issue · email · verify]
```

## Gaps closed in this pass

| Gap | Effect before | Now |
|---|---|---|
| Members weren't told they'd been added | They never knew to sign in | Invite email to every listed member, plus a shareable `/join/CODE` link (copy or WhatsApp) |
| Joining needed a code typed by hand | Friction, typos | The link opens a page showing the team, and the code is pre-filled after sign-in |
| Only the lead heard about payment | Members unsure if they're registered | Every member gets a "you're registered" email with a link to their pass |
| Members couldn't fix their own details | Wrong T-shirt sizes and food counts unless the lead edited | "My details" on the dashboard until registration closes |
| No overview of what to do next | Steps discovered by clicking around | Journey tracker with deadlines and one next action |
| The cost appeared only at checkout | Leads registered without knowing the fee | The registration form keeps a live estimate (fee × members + GST) beside the form, using the same arithmetic as checkout, with what happens next |
| Default 404 and error screens | Dead ends with no way back | Branded pages linking home and to the dashboard |
| Judge area was a bare placeholder | Staff unsure what to expect | Explains what's coming and when |
| No link preview for sharing | Plain links on WhatsApp | Branded share image (Open Graph) |

## Phase 5 and results: gaps closed

| Gap | Effect before | Now |
|---|---|---|
| No way to submit the build | Judges had nothing to review after Round 1 | Submissions page: repository, demo, deck, video and code per round, any member can edit until the deadline |
| Large files | Uploading through the app would exhaust memory | Signed uploads straight to storage with a progress bar; links accepted when storage isn't set up |
| Late commits | A team could keep pushing after the code freeze | The repository's head commit is recorded just after the freeze; judges open that exact commit, and later-dated commits are flagged |
| Judging was a placeholder | Judging had to happen outside the platform | Blind queue and rubric scorepad with a live weighted total, private notes and save-and-next |
| Harsh vs generous judges | A team's luck depended on who judged it | Normalised ranking (per-judge z-scores) alongside the plain average |
| Shortlists by hand | Status changes and emails would be manual, team by team | Publish the top N in one step; every entrant team is emailed; publishing again is safe |
| "All set" forever | Eliminated teams were told they were ready for the hackathon | The dashboard ends kindly: a thank-you, a congratulations, or the wrap-up |
| No winners page or certificates | Results and certificates had to be handled outside the platform | Public winners podium (names and links only with consent), PDF certificates with a QR code and a public verification page |

