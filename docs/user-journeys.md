# YRC Hackathon 2027: user journeys

How each kind of person moves through the platform, what they see at each step, and the gaps this pass closed. Routes are relative to the hackathon site (`hackathon/`).

## People

| Who | Wants to | Signs in as |
|---|---|---|
| **Visitor** | Understand the event and decide to register | (not signed in) |
| **Team lead** | Register a team, pay, pick a problem, submit the idea | Participant |
| **Invited member** | Join their lead's team and get their own pass | Participant |
| **Volunteer** | Check people in and hand out meals and T-shirts | Volunteer |
| **Judge / mentor** | Score or guide teams (Phase 5) | Judge / Mentor |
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
