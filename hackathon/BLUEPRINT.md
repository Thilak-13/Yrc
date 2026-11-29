# End-to-End Self-Contained Hackathon Platform — Technical Blueprint

> **How to use this document with Claude:** Upload or attach this file as Project Knowledge (or save it as `CLAUDE.md` in your repository root). Ask Claude to build the platform phase by phase following the architecture, strict invariants, and verified late-2026 package versions defined below.

---

## 1. Project Vision & Non-Negotiable Principles

Build a **100% self-contained, start-to-end hackathon web platform** that handles the entire participant and organiser lifecycle inside a single domain—from landing page discovery and paid registration through multi-round judging, live finale pitching, and verifiable certificates.

### Core Invariants
1. **Zero External Platform Detours:** Participants never leave our domain for forms, ticket checkout, file uploads, judging, or certificates. Payments run inside an embedded in-page modal (Razorpay `checkout.js`).
2. **Zero Third-Party Tracking:** No Google Analytics, Meta Pixels, Hotjar, or external font/script CDNs. All fonts are self-hosted via `next/font/local`.
3. **Self-Hosted Data Sovereignty:** Google and GitHub OAuth are used strictly as **identity verifiers** through self-hosted **Better Auth** (no Clerk, Auth0, or Firebase). All sessions, team rosters, Razorpay orders, submissions, and judge scores live strictly in our own **PostgreSQL 19** database and **RustFS** object storage.
4. **Tamper-Proof Indian Billing:** All pricing (base fees, per-team vs. per-member multipliers, food/boarding add-ons, and GST) is computed strictly on the server in **INR paise** before generating a Razorpay Order ID.

---

## 2. Verified Late-2026 Technology Stack

Do not downgrade or substitute these core packages unless explicitly requested.

| Layer | Technology & Version | Purpose |
| :--- | :--- | :--- |
| **Runtime** | **Node.js 26.13.1 LTS ("Lithium")** | Active LTS runtime (supported through April 2029) |
| **Framework** | **Next.js 16.4.5+ (App Router)** | Turbopack builds, React 19.3, Cache Components, Instant Navigations, patched Nov 2026 security release |
| **Styling & UI** | **Tailwind CSS v4.3.5 + shadcn/ui** | CSS-first `@theme` config (Oxide engine), copy-owned UI components |
| **API Layer** | **Next.js Server Actions + Route Handlers** *(or tRPC)* | End-to-end TypeScript safety without a separate API server |
| **Authentication** | **Better Auth + `@better-auth/drizzle-adapter`** | Google OAuth, GitHub OAuth, verified-email account linking, Email OTP fallback, optional Passkeys |
| **Database & ORM** | **PostgreSQL 19 + Drizzle ORM** | Strict relational integrity, atomic row locks (`SELECT ... FOR UPDATE`), Drizzle Relations v2 |
| **Cache & Queues** | **Valkey 9.2.1 + BullMQ** | Session caching, rate limiting, live B+ tree leaderboards, async webhook/PDF/email workers |
| **Object Storage** | **RustFS** *(Apache-2.0 S3-compatible)* | Self-hosted storage for problem PDFs, pitch decks, code ZIPs, demo videos, and certificates |
| **Payments** | **Razorpay Embedded Checkout + Webhooks** | UPI Intent, cards, netbanking inside an in-page modal; server-side Orders API |
| **Self-Hosted PaaS** | **Coolify v4** *(or Dokploy)* | Single-VPS Docker deployment on an Indian region (Mumbai / Bengaluru / Chennai) |

---

## 3. End-to-End 7-Stage Hackathon Lifecycle

### Stage 1: Landing Page & Frictionless Onboarding
- **Public Showcase (`/`):** Hero section with countdown timer, tracks/themes, prize breakdown, schedule timeline, sponsors, FAQs, and sticky **"Register Now"** CTA.
- **Instant Auth (`/login`):** One-click **GitHub OAuth** (primary for developers), **Google OAuth** (for non-tech/ideathon tracks), and **6-digit Email OTP** fallback (for judges, mentors, and school participants).
- **Onboarding Router (`/onboarding`):** Automatically routes signed-in users based on role (`PARTICIPANT`, `MENTOR`, `JUDGE`, `VOLUNTEER`, `ADMIN`) and registration completion state.

### Stage 2: Team Formation, Dual Billing & Add-On Cart
- **Team Creation:** Team Lead creates a team (configurable size, e.g., 1–4 members), enters member profiles (name, email, college/org, dietary preference `[VEG | NON_VEG | JAIN]`, T-shirt size, GitHub username), or shares an internal invite code.
- **Dual Pricing Engine (Configurable Per Track):**
  - `PER_TEAM`: Flat fee per squad regardless of headcount (e.g., `₹1,000` per team).
  - `PER_MEMBER`: Dynamic fee multiplied by team size (e.g., `₹300 × member_count`).
  - **Payment Mode:** Unified Team Lead checkout by default (recommended to prevent incomplete teams), with an optional per-member split-pay toggle.
- **E-Commerce Add-On Cart:**
  - *Per-Member Add-Ons:* Meal passes (Breakfast/Lunch/Dinner combos, midnight snacks), overnight boarding/accommodation, merch/T-shirts.
  - *Per-Team Add-Ons:* Hardware kits, dedicated mentor slots, extension boards.
- **Server-Side Checkout & Invoices:** Itemised breakdown (Base + Add-ons + GST) validated server-side, paid via Razorpay modal, followed by auto-generated PDF receipts for college reimbursement.

### Stage 3: Problem Statement Selection & Lock-In
- **Filterable Catalog (`/dashboard/problems`):** Filter challenges by track, domain, difficulty, or sponsor.
- **Atomic Slot Caps:** Optional `max_teams` cap per problem statement. Use PostgreSQL row-level locking (`SELECT ... FOR UPDATE`) inside a Drizzle transaction to guarantee zero oversubscription during rush hour.
- **Idea Abstract Lock:** Teams submit an in-app rich-text abstract and lock their chosen problem statement prior to Round 1.

### Stage 4: On-Ground Check-In & QR Entitlements
- **Unified Participant QR Badge:** Each confirmed participant receives a signed cryptographic QR token inside `/dashboard/pass`.
- **Built-In Volunteer Scanner (`/scanner`):** Mobile-first PWA route accessible strictly to `VOLUNTEER` and `ADMIN` roles. Supports instant scanning for:
  - Venue gate check-in (marks participant & team as `CHECKED_IN`).
  - Paid add-on & meal redemption (deducts lunch, dinner, midnight snacks, or boarding kits with duplicate-scan protection).

### Stage 5: Multi-Round Reviews & Mentorship Checkpoints
- **Time-Gated Submission Windows:** Configurable rounds (e.g., Round 1 Ideation, Round 2 Mid-Point Prototype, Round 3 Code Freeze) that open and auto-lock strictly by server timestamp.
- **Direct-to-RustFS Uploads:** Generate short-lived presigned S3 upload URLs so pitch decks (PDF), demo videos, and final code ZIPs upload straight to RustFS without exhausting Node.js memory.
- **GitHub Verification:** Auto-populate linked GitHub handle, let teams select their repository inside our UI, and verify final commit timestamps against the code-freeze cutoff.
- **Blind Judging Mode (`/judge`):** During preliminary rounds, hide participant names, emails, and colleges—displaying only `Team Code` and submitted artifacts inside an embedded PDF/video viewer.
- **Weighted Rubric Scoring & Shortlisting:** Judges enter criteria-weighted scores + feedback notes. Organisers filter and advance top `N` teams with one click, updating team statuses (`REGISTERED` → `ROUND_1_PASSED` → `FINALIST`).

### Stage 6: Grand Finale & Live Pitching
- **Live Pitch Queue (`/finale`):** Real-time display of speaking order, on-screen countdown timer (e.g., 5 min pitch + 3 min Q&A), and active team banner.
- **Jury Scorepad & Normalisation:** Final jury panel submits live scores; backend averages multi-judge scores with optional Z-score normalisation to counter harsh/lenient judge bias.
- **Zero-Lag Leaderboard:** Maintain live finalist rankings in **Valkey 9.2** sorted sets (`ZADD` / `ZREVRANGE`) backed by persistent PostgreSQL rows.

### Stage 7: Winner Announcement, Showcase & Certificates
- **Results & Public Gallery (`/winners`):** Publishes 1st, 2nd, 3rd, and Track Winners with consented project links.
- **Verifiable PDF Certificates:** BullMQ worker renders personalised PDF certificates (Participation, Finalist, Winner, Mentor, Judge), uploads them to RustFS, and exposes a public verification endpoint (`/verify/[certId]`).
- **Automated Post-Event PII Purge:** Admin-triggered or scheduled 30-day job to wipe phone numbers, dietary logs, and billing metadata while preserving anonymised stats and certificate verification records.

---

## 4. Route Map & RBAC Matrix

| Route Prefix | Allowed Roles | Description |
| :--- | :--- | :--- |
| `/`, `/winners`, `/verify/[certId]` | Public | Landing page, public showcase, certificate verifier |
| `/login`, `/api/auth/[...all]` | Public | Better Auth login UI (Google, GitHub, Email OTP) & handlers |
| `/onboarding`, `/dashboard/*` | `PARTICIPANT` (and above) | Team setup, billing cart, problem lock, QR pass, submissions |
| `/scanner/*` | `VOLUNTEER`, `ADMIN` | Mobile QR camera scanner for gate entry & meal/add-on claims |
| `/judge/*` | `JUDGE`, `MENTOR`, `ADMIN` | Blind artifact viewer, rubric scorepads, finale jury panel |
| `/admin/*` | `ADMIN` | Event config, pricing/add-ons, slot caps, shortlisting, PII purge |
| `/api/webhooks/razorpay` | Signed Webhook Only | HMAC-SHA256 verified Razorpay webhook listener |

---

## 5. Complete Better Auth Configuration (Next.js 16 + Drizzle ORM)

### 5.1 Install Dependencies

```bash
pnpm add better-auth @better-auth/drizzle-adapter drizzle-orm pg ioredis nodemailer bullmq razorpay @aws-sdk/client-s3 @aws-sdk/s3-request-presigner zod
pnpm add -D drizzle-kit @types/pg @types/nodemailer
```

### 5.2 Environment Variables (`.env.local`)

```env
# App & Better Auth
NEXT_PUBLIC_APP_URL=https://hack.yourdomain.in
BETTER_AUTH_URL=https://hack.yourdomain.in
BETTER_AUTH_SECRET=replace-with-32-byte-random-base64-secret

# Self-Hosted Infrastructure
DATABASE_URL=postgresql://hackuser:strongpass@localhost:5432/hackathon
VALKEY_URL=redis://localhost:6379

# RustFS (Self-Hosted S3-Compatible Object Storage)
S3_ENDPOINT=https://storage.yourdomain.in
S3_REGION=ap-south-1
S3_BUCKET=hackathon-assets
S3_ACCESS_KEY_ID=your-rustfs-access-key
S3_SECRET_ACCESS_KEY=your-rustfs-secret-key

# Google OAuth (Callback: https://hack.yourdomain.in/api/auth/callback/google)
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret

# GitHub OAuth (Callback: https://hack.yourdomain.in/api/auth/callback/github)
GITHUB_CLIENT_ID=your-github-client-id
GITHUB_CLIENT_SECRET=your-github-client-secret

# Self-Hosted SMTP for Email OTP & Receipts
SMTP_HOST=smtp.yourdomain.in
SMTP_PORT=587
SMTP_USER=no-reply@yourdomain.in
SMTP_PASS=your-smtp-password
SMTP_FROM="Hackathon Portal <no-reply@yourdomain.in>"

# Razorpay (Embedded Checkout + Webhooks)
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_live_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=your-razorpay-key-secret
RAZORPAY_WEBHOOK_SECRET=your-razorpay-webhook-secret

# QR Pass Signing Secret
QR_SIGNING_SECRET=replace-with-32-byte-hex-secret
```

### 5.3 Auth Schema (`src/db/schema/auth.ts`)

```ts
import {
  pgTable,
  pgEnum,
  text,
  boolean,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "PARTICIPANT",
  "MENTOR",
  "JUDGE",
  "VOLUNTEER",
  "ADMIN",
]);

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: userRoleEnum("role").notNull().default("PARTICIPANT"),
  githubUsername: text("github_username"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)]
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)]
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
);
```

### 5.4 Database Client (`src/db/index.ts`)

```ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as authSchema from "./schema/auth";

const globalForDb = globalThis as unknown as { pool?: Pool };

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 20,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pool = pool;
}

export const db = drizzle(pool, { schema: { ...authSchema } });
```

### 5.5 Self-Hosted SMTP Mailer (`src/lib/mailer.ts`)

```ts
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT ?? 587),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendOtpEmail(params: {
  email: string;
  otp: string;
  type: "sign-in" | "email-verification" | "forget-password";
}) {
  const subjectMap = {
    "sign-in": "Your Hackathon Sign-In Code",
    "email-verification": "Verify Your Hackathon Email",
    "forget-password": "Reset Your Password",
  };

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: params.email,
    subject: subjectMap[params.type],
    text: `Your 6-digit code is ${params.otp}. It expires in 5 minutes.`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
        <h2>${subjectMap[params.type]}</h2>
        <p>Enter this code in the hackathon portal to continue:</p>
        <p style="font-size: 32px; font-weight: 700; letter-spacing: 6px; margin: 24px 0;">
          ${params.otp}
        </p>
        <p style="color: #666; font-size: 13px;">Valid for 5 minutes.</p>
      </div>
    `,
  });
}
```

### 5.6 Better Auth Server Instance (`src/lib/auth.ts`)

```ts
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { emailOTP } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import Redis from "ioredis";
import { db } from "@/db";
import * as authSchema from "@/db/schema/auth";
import { sendOtpEmail } from "@/lib/mailer";

const valkey = new Redis(process.env.VALKEY_URL!);

export const auth = betterAuth({
  appName: "Hackathon Portal",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: authSchema,
  }),

  secondaryStorage: {
    get: async (key) => await valkey.get(key),
    set: async (key, value, ttl) => {
      if (ttl) {
        await valkey.set(key, value, "EX", ttl);
      } else {
        await valkey.set(key, value);
      }
    },
    delete: async (key) => {
      await valkey.del(key);
    },
  },

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "PARTICIPANT",
        input: false,
      },
      githubUsername: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },

  account: {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "github"],
      allowDifferentEmails: false,
    },
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      scope: ["openid", "email", "profile"],
    },
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      scope: ["read:user", "user:email"],
      mapProfileToUser: (profile) => ({
        githubUsername: profile.login,
      }),
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 60,
  },

  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 5,
      async sendVerificationOTP({ email, otp, type }) {
        void sendOtpEmail({ email, otp, type });
      },
    }),
    // Must remain last so Next.js 16 Server Actions set cookies correctly
    nextCookies(),
  ],
});

export type Auth = typeof auth;
export type Session = typeof auth.$Infer.Session;
```

### 5.7 Catch-All Route, Client SDK & Role Guards

**`src/app/api/auth/[...all]/route.ts`**
```ts
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

export const { GET, POST } = toNextJsHandler(auth);
```

**`src/lib/auth-client.ts`**
```ts
import { createAuthClient } from "better-auth/react";
import {
  emailOTPClient,
  inferAdditionalFields,
} from "better-auth/client/plugins";
import type { Auth } from "@/lib/auth";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL,
  plugins: [emailOTPClient(), inferAdditionalFields<Auth>()],
});

export const { signIn, signOut, useSession, linkSocial, emailOtp } = authClient;
```

**`src/lib/auth-guard.ts`**
```ts
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, type Session } from "@/lib/auth";

export type UserRole =
  | "PARTICIPANT"
  | "MENTOR"
  | "JUDGE"
  | "VOLUNTEER"
  | "ADMIN";

export async function getServerSession(): Promise<Session | null> {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireAuth(): Promise<Session> {
  const session = await getServerSession();
  if (!session) redirect("/login");
  return session;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<Session> {
  const session = await requireAuth();
  const role = (session.user.role ?? "PARTICIPANT") as UserRole;
  if (!allowedRoles.includes(role)) redirect("/dashboard?error=unauthorized");
  return session;
}
```

---

## 6. Core Domain Database Blueprint (PostgreSQL 19 + Drizzle ORM)

Extend `src/db/schema/` with the following relational tables linked to `user.id`:

1. **`tracks`**
   - `id`, `slug`, `name`, `description`, `pricingMode` (`PER_TEAM | PER_MEMBER`), `basePricePaise`, `gstPercent`, `minTeamSize`, `maxTeamSize`, `allowSplitPayment`, `isActive`
2. **`addons`**
   - `id`, `trackId`, `name`, `category` (`FOOD | BOARDING | MERCH | HARDWARE`), `scope` (`PER_MEMBER | PER_TEAM`), `pricePaise`, `maxQuantity`, `stockRemaining`, `isActive`
3. **`teams` & `team_members`**
   - `teams`: `id`, `teamCode` (public blind-judging identifier e.g. `HACK-042`), `name`, `trackId`, `leaderId`, `inviteCode`, `problemStatementId`, `abstractText`, `paymentStatus` (`UNPAID | PARTIAL | PAID`), `stageStatus` (`REGISTERED | CHECKED_IN | ROUND_1_PASSED | ROUND_2_PASSED | FINALIST | WINNER | ELIMINATED`)
   - `team_members`: `id`, `teamId`, `userId`, `fullName`, `email`, `phone`, `institution`, `dietaryPref` (`VEG | NON_VEG | JAIN`), `tshirtSize`, `githubUsername`, `paymentStatus`
4. **`orders` & `order_items`**
   - `orders`: `id`, `teamId`, `payerUserId`, `razorpayOrderId`, `razorpayPaymentId`, `subtotalPaise`, `gstPaise`, `totalPaise`, `status` (`CREATED | PAID | FAILED | REFUNDED`), `invoicePdfKey`, `paidAt`
   - `order_items`: `id`, `orderId`, `itemType` (`BASE_REGISTRATION | ADDON`), `addonId`, `teamMemberId` (nullable for team-scoped items), `quantity`, `unitPricePaise`, `lineTotalPaise`
5. **`entitlements`**
   - `id`, `teamMemberId`, `qrTokenHash`, `entitlementType` (`GATE_CHECKIN | BREAKFAST | LUNCH | DINNER | MIDNIGHT_SNACK | BOARDING | MERCH`), `redeemedAt`, `redeemedByVolunteerId`
6. **`problem_statements`**
   - `id`, `trackId`, `code`, `title`, `domain`, `descriptionMarkdown`, `attachmentPdfKey`, `maxTeams`, `lockedCount`
7. **`rounds` & `submissions`**
   - `rounds`: `id`, `trackId`, `orderIndex`, `name`, `opensAt`, `closesAt`, `isBlindJudging`, `rubricJson` (array of `{ key, label, maxScore, weight }`)
   - `submissions`: `id`, `teamId`, `roundId`, `repoUrl`, `verifiedCommitSha`, `verifiedCommitAt`, `deckPdfKey`, `videoKey`, `codeZipKey`, `liveDemoUrl`, `notes`, `submittedAt`
8. **`evaluations`**
   - `id`, `roundId`, `teamId`, `judgeUserId`, `scoresJson`, `weightedTotal`, `normalisedScore`, `privateFeedback`, `submittedAt`
   - Unique constraint on `(roundId, teamId, judgeUserId)`.
9. **`certificates`**
   - `id`, `certCode` (unique public ID for `/verify/[certCode]`), `userId`, `teamId`, `category` (`PARTICIPATION | FINALIST | WINNER | MENTOR | JUDGE`), `awardTitle`, `pdfKey`, `issuedAt`

---

## 7. Server-Side Payment & Webhook Contract (Razorpay + BullMQ)

1. **Price Calculation:** Browser sends `{ teamId, trackId, selectedAddons: [{ addonId, teamMemberId?, qty }] }`. Server queries `tracks` and `addons` tables, computes `subtotalPaise`, `gstPaise`, and `totalPaise`, creates a Razorpay Order (`amount: totalPaise, currency: "INR"`), and stores a `CREATED` row in `orders`.
2. **Embedded Checkout:** Browser opens Razorpay `checkout.js` modal with `order_id` only—never redirects off-domain.
3. **Synchronous UI Verification:** After modal success, a Server Action verifies `HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)` to show an instant confirmation screen.
4. **Authoritative Webhook (`/api/webhooks/razorpay`):**
   - Read raw request body (`await req.text()`).
   - Verify `X-Razorpay-Signature` with `crypto.timingSafeEqual` against `RAZORPAY_WEBHOOK_SECRET`.
   - Enqueue event (`order.paid`, `payment.captured`, `payment.failed`) into **BullMQ** and return HTTP `200` within 5 seconds.
   - Worker runs idempotently inside a PostgreSQL transaction: marks `orders.status = 'PAID'`, updates `teams.paymentStatus`, generates signed QR `entitlements` rows for entry + paid add-ons, renders PDF invoice to RustFS, and emails the receipt via self-hosted SMTP.

---

## 8. Self-Hosting & Security Hardening Checklist

- **VPS Placement:** Deploy via **Coolify v4** (or Dokploy) on an Indian VPS region (Mumbai, Bengaluru, or Chennai) for low-latency UPI checkout and campus Wi-Fi scanning.
- **Private Control Plane:** Never expose the Coolify/Dokploy admin dashboard port to the public internet. Lock it behind firewall rules and access exclusively via Tailscale VPN or SSH tunnel.
- **Framework Patching:** Pin Next.js to `>=16.4.5` (and Node.js to `>=26.13.1`) to stay protected against the 2026 App Router and Cache Components security advisories.
- **No Trust in Client Input:** Validate every Server Action and Route Handler with `zod`, enforce `requireRole()` on the server, and verify team ownership before returning presigned RustFS URLs.

---

## 9. Recommended Implementation Roadmap (For Claude)

Build and verify one phase at a time in this exact order:

1. **Phase 1 — Foundation & Auth:** Initialise Next.js 16.4.5 + Tailwind v4.3 + shadcn/ui + Drizzle ORM + PostgreSQL 19 + Valkey 9.2 + Better Auth (Google, GitHub, Email OTP) + RBAC layouts.
2. **Phase 2 — Domain Schema & Admin Seed:** Implement all Section 6 Drizzle tables, relations, migrations, and an admin seed script for tracks, add-ons, rounds, and sample problem statements.
3. **Phase 3 — Landing Page, Team Onboarding & Razorpay Cart:** Build the public landing page, multi-step team registration, dual per-team/per-member + add-on cart calculator, Razorpay modal checkout, and BullMQ webhook worker.
4. **Phase 4 — Problem Statement Locking & QR Scanner PWA:** Implement atomic `SELECT ... FOR UPDATE` problem locking, cryptographic participant QR pass page, and `/scanner` camera verification UI.
5. **Phase 5 — Multi-Round Submissions & Blind Judging:** Wire RustFS presigned uploads, GitHub commit verification, time-gated submission forms, `/judge` blind viewer & rubric scorepad, and one-click shortlisting.
6. **Phase 6 — Live Finale, Certificates & Production Docker Setup:** Build the Valkey-backed live pitch queue/leaderboard, BullMQ PDF certificate generator + `/verify/[certId]`, 30-day PII purge job, and `docker-compose.yml` for Coolify v4.