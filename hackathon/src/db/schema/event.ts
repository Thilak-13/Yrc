import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/* ─────────────────────────── Enums ─────────────────────────── */

export const pricingModeEnum = pgEnum("pricing_mode", ["PER_TEAM", "PER_MEMBER"]);
export const addonCategoryEnum = pgEnum("addon_category", ["FOOD", "BOARDING", "MERCH", "HARDWARE"]);
export const addonScopeEnum = pgEnum("addon_scope", ["PER_MEMBER", "PER_TEAM"]);
export const paymentStatusEnum = pgEnum("payment_status", ["UNPAID", "PARTIAL", "PAID"]);
export const stageStatusEnum = pgEnum("stage_status", [
  "REGISTERED",
  "CHECKED_IN",
  "ROUND_1_PASSED",
  "ROUND_2_PASSED",
  "FINALIST",
  "WINNER",
  "ELIMINATED",
]);
export const dietaryPrefEnum = pgEnum("dietary_pref", ["VEG", "NON_VEG", "JAIN"]);
export const orderStatusEnum = pgEnum("order_status", ["CREATED", "PAID", "FAILED", "REFUNDED"]);
export const orderItemTypeEnum = pgEnum("order_item_type", ["BASE_REGISTRATION", "ADDON"]);
export const entitlementTypeEnum = pgEnum("entitlement_type", [
  "GATE_CHECKIN",
  "BREAKFAST",
  "LUNCH",
  "DINNER",
  "MIDNIGHT_SNACK",
  "BOARDING",
  "MERCH",
]);
export const certificateCategoryEnum = pgEnum("certificate_category", [
  "PARTICIPATION",
  "FINALIST",
  "WINNER",
  "MENTOR",
  "JUDGE",
]);
/** Outcome of checking a submission's GitHub repository (src/lib/submissions/github.ts). */
export const repoCheckStatusEnum = pgEnum("repo_check_status", ["FOUND", "VERIFIED", "LATE_COMMITS", "NOT_FOUND", "UNREACHABLE"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};
const tz = (name: string) => timestamp(name, { withTimezone: true });

/* ─────────────────────── Sequences ─────────────────────── */

/** Drives public team codes: YRC27-001, YRC27-002, … */
export const teamCodeSeq = pgSequence("team_code_seq", { startWith: 1 });
/** Drives gap-free-ish invoice numbers: YRC27-INV-00001, … */
export const invoiceNumberSeq = pgSequence("invoice_number_seq", { startWith: 1 });

/* ─────────────────────── Event settings ─────────────────────── */

/** Single-row table holding the event's public facts and key dates (editable from /admin). */
export const eventSettings = pgTable(
  "event_settings",
  {
    id: integer("id").primaryKey().default(1),
    name: text("name").notNull(),
    tagline: text("tagline"),
    venue: text("venue").notNull(),
    registrationOpensAt: tz("registration_opens_at").notNull(),
    registrationClosesAt: tz("registration_closes_at").notNull(),
    startsAt: tz("starts_at").notNull(),
    endsAt: tz("ends_at").notNull(),
    /** When set, /winners shows the awards; null keeps results private. */
    resultsPublishedAt: tz("results_published_at"),
    ...timestamps,
  },
  (t) => [
    check("event_settings_singleton", sql`${t.id} = 1`),
    check("event_settings_registration_window", sql`${t.registrationClosesAt} > ${t.registrationOpensAt}`),
    check("event_settings_event_window", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

/* ─────────────────────── Tracks & add-ons ─────────────────────── */

export const tracks = pgTable(
  "tracks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    pricingMode: pricingModeEnum("pricing_mode").notNull(),
    basePricePaise: integer("base_price_paise").notNull(),
    gstPercent: integer("gst_percent").notNull().default(0),
    minTeamSize: integer("min_team_size").notNull().default(1),
    maxTeamSize: integer("max_team_size").notNull().default(4),
    allowSplitPayment: boolean("allow_split_payment").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    check("tracks_price_nonnegative", sql`${t.basePricePaise} >= 0`),
    check("tracks_gst_range", sql`${t.gstPercent} between 0 and 28`),
    check("tracks_team_size", sql`${t.minTeamSize} >= 1 and ${t.maxTeamSize} >= ${t.minTeamSize}`),
  ],
);

export const addons = pgTable(
  "addons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = available on every track */
    trackId: uuid("track_id").references(() => tracks.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    category: addonCategoryEnum("category").notNull(),
    scope: addonScopeEnum("scope").notNull(),
    pricePaise: integer("price_paise").notNull(),
    maxQuantity: integer("max_quantity").notNull().default(1),
    /** null = unlimited stock */
    stockRemaining: integer("stock_remaining"),
    /** Entitlement granted per unit bought (e.g. a meal pass → LUNCH); null for physical goods. */
    entitlementType: entitlementTypeEnum("entitlement_type"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    check("addons_price_nonnegative", sql`${t.pricePaise} >= 0`),
    check("addons_max_quantity", sql`${t.maxQuantity} >= 1`),
    check("addons_stock_nonnegative", sql`${t.stockRemaining} is null or ${t.stockRemaining} >= 0`),
    index("addons_track_id_idx").on(t.trackId),
  ],
);

/* ─────────────────────── Problem statements ─────────────────────── */

export const problemStatements = pgTable(
  "problem_statements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "restrict" }),
    code: text("code").notNull().unique(),
    title: text("title").notNull(),
    domain: text("domain").notNull(),
    difficulty: text("difficulty"),
    sponsor: text("sponsor"),
    descriptionMarkdown: text("description_markdown").notNull().default(""),
    attachmentPdfKey: text("attachment_pdf_key"),
    /** null = no cap */
    maxTeams: integer("max_teams"),
    lockedCount: integer("locked_count").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    check("problem_statements_max_teams", sql`${t.maxTeams} is null or ${t.maxTeams} >= 1`),
    // Backstop for SELECT … FOR UPDATE locking: the database itself refuses oversubscription.
    check(
      "problem_statements_cap",
      sql`${t.lockedCount} >= 0 and (${t.maxTeams} is null or ${t.lockedCount} <= ${t.maxTeams})`,
    ),
    index("problem_statements_track_id_idx").on(t.trackId),
  ],
);

/* ─────────────────────── Teams ─────────────────────── */

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public blind-judging identifier, e.g. YRC27-042 */
    teamCode: text("team_code").notNull().unique(),
    name: text("name").notNull(),
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "restrict" }),
    leaderId: text("leader_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    inviteCode: text("invite_code").notNull().unique(),
    problemStatementId: uuid("problem_statement_id").references(() => problemStatements.id, {
      onDelete: "set null",
    }),
    abstractText: text("abstract_text"),
    abstractLockedAt: tz("abstract_locked_at"),
    paymentStatus: paymentStatusEnum("payment_status").notNull().default("UNPAID"),
    stageStatus: stageStatusEnum("stage_status").notNull().default("REGISTERED"),
    /** The team agreed to show its project (name, links) on the public winners page. */
    showcaseConsent: boolean("showcase_consent").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index("teams_track_id_idx").on(t.trackId),
    index("teams_leader_id_idx").on(t.leaderId),
    index("teams_problem_statement_id_idx").on(t.problemStatementId),
  ],
);

export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    /** null until the invited member signs in and claims their seat */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    isLeader: boolean("is_leader").notNull().default(false),
    fullName: text("full_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    institution: text("institution"),
    dietaryPref: dietaryPrefEnum("dietary_pref"),
    tshirtSize: text("tshirt_size"),
    githubUsername: text("github_username"),
    paymentStatus: paymentStatusEnum("payment_status").notNull().default("UNPAID"),
    ...timestamps,
  },
  (t) => [
    // A person can belong to only one team for the event.
    uniqueIndex("team_members_user_id_unique").on(t.userId),
    uniqueIndex("team_members_email_unique").on(sql`lower(${t.email})`),
    // At most one leader row per team.
    uniqueIndex("team_members_one_leader").on(t.teamId).where(sql`${t.isLeader}`),
    index("team_members_team_id_idx").on(t.teamId),
  ],
);

/* ─────────────────────── Orders ─────────────────────── */

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "restrict" }),
    payerUserId: text("payer_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    razorpayOrderId: text("razorpay_order_id").unique(),
    razorpayPaymentId: text("razorpay_payment_id").unique(),
    subtotalPaise: integer("subtotal_paise").notNull(),
    gstPaise: integer("gst_paise").notNull(),
    totalPaise: integer("total_paise").notNull(),
    status: orderStatusEnum("status").notNull().default("CREATED"),
    invoiceNumber: text("invoice_number").unique(),
    invoicePdfKey: text("invoice_pdf_key"),
    paidAt: tz("paid_at"),
    ...timestamps,
  },
  (t) => [
    check("orders_amounts_nonnegative", sql`${t.subtotalPaise} >= 0 and ${t.gstPaise} >= 0`),
    check("orders_total_matches", sql`${t.totalPaise} = ${t.subtotalPaise} + ${t.gstPaise}`),
    check("orders_paid_has_payment", sql`${t.status} <> 'PAID' or (${t.razorpayPaymentId} is not null and ${t.paidAt} is not null)`),
    index("orders_team_id_idx").on(t.teamId),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    itemType: orderItemTypeEnum("item_type").notNull(),
    addonId: uuid("addon_id").references(() => addons.id, { onDelete: "restrict" }),
    /** null for team-scoped items */
    teamMemberId: uuid("team_member_id").references(() => teamMembers.id, { onDelete: "restrict" }),
    /** Snapshot of the item name at purchase time, for invoices. */
    description: text("description").notNull(),
    quantity: integer("quantity").notNull(),
    unitPricePaise: integer("unit_price_paise").notNull(),
    lineTotalPaise: integer("line_total_paise").notNull(),
  },
  (t) => [
    check("order_items_quantity", sql`${t.quantity} >= 1`),
    check("order_items_line_total", sql`${t.lineTotalPaise} = ${t.quantity} * ${t.unitPricePaise}`),
    check(
      "order_items_addon_matches_type",
      sql`(${t.itemType} = 'ADDON') = (${t.addonId} is not null)`,
    ),
    index("order_items_order_id_idx").on(t.orderId),
  ],
);

/* ─────────────────────── Entitlements (QR) ─────────────────────── */

export const entitlements = pgTable(
  "entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamMemberId: uuid("team_member_id")
      .notNull()
      .references(() => teamMembers.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    /** Hash of the signed pass token, so a leaked database row can't be replayed as a QR code. */
    qrTokenHash: text("qr_token_hash"),
    entitlementType: entitlementTypeEnum("entitlement_type").notNull(),
    redeemedAt: tz("redeemed_at"),
    redeemedByVolunteerId: text("redeemed_by_volunteer_id").references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    // Duplicate-scan protection: each member holds each entitlement at most once.
    unique("entitlements_member_type_unique").on(t.teamMemberId, t.entitlementType),
    // A redeeming volunteer implies a redemption time (the volunteer may later be deleted → null).
    check("entitlements_redeemed_consistent", sql`${t.redeemedByVolunteerId} is null or ${t.redeemedAt} is not null`),
    index("entitlements_qr_token_hash_idx").on(t.qrTokenHash),
  ],
);

/* ─────────────────────── Rounds, submissions, evaluations ─────────────────────── */

export type RubricCriterion = { key: string; label: string; maxScore: number; weight: number };

export const rounds = pgTable(
  "rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull(),
    name: text("name").notNull(),
    opensAt: tz("opens_at").notNull(),
    closesAt: tz("closes_at").notNull(),
    isBlindJudging: boolean("is_blind_judging").notNull().default(true),
    rubricJson: jsonb("rubric_json").$type<RubricCriterion[]>().notNull(),
    /** When the organisers last published this round's shortlist (team stages were updated). */
    shortlistedAt: tz("shortlisted_at"),
    ...timestamps,
  },
  (t) => [
    unique("rounds_track_order_unique").on(t.trackId, t.orderIndex),
    check("rounds_window", sql`${t.closesAt} > ${t.opensAt}`),
  ],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    roundId: uuid("round_id")
      .notNull()
      .references(() => rounds.id, { onDelete: "cascade" }),
    repoUrl: text("repo_url"),
    verifiedCommitSha: text("verified_commit_sha"),
    verifiedCommitAt: tz("verified_commit_at"),
    deckPdfKey: text("deck_pdf_key"),
    videoKey: text("video_key"),
    codeZipKey: text("code_zip_key"),
    liveDemoUrl: text("live_demo_url"),
    /** Links teams can give instead of uploading (e.g. Google Drive, YouTube). */
    deckUrl: text("deck_url"),
    videoUrl: text("video_url"),
    notes: text("notes"),
    submittedByUserId: text("submitted_by_user_id").references(() => user.id, { onDelete: "set null" }),
    repoCheckStatus: repoCheckStatusEnum("repo_check_status"),
    repoCheckedAt: tz("repo_checked_at"),
    /** Last saved (submissions stay editable until the round closes). */
    submittedAt: tz("submitted_at").notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [unique("submissions_team_round_unique").on(t.teamId, t.roundId)],
);

export const evaluations = pgTable(
  "evaluations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roundId: uuid("round_id")
      .notNull()
      .references(() => rounds.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    judgeUserId: text("judge_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    scoresJson: jsonb("scores_json").$type<Record<string, number>>().notNull(),
    /** Weighted total scaled ×100 to stay in integers (e.g. 87.25 → 8725). */
    weightedTotal: integer("weighted_total").notNull(),
    /** Z-score ×1000, filled in when normalisation runs. */
    normalisedScore: integer("normalised_score"),
    privateFeedback: text("private_feedback"),
    submittedAt: tz("submitted_at").notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [
    unique("evaluations_round_team_judge_unique").on(t.roundId, t.teamId, t.judgeUserId),
    index("evaluations_round_team_idx").on(t.roundId, t.teamId),
  ],
);

/* ─────────────────────── Awards ─────────────────────── */

/** Prizes shown on /winners once results are published (event_settings.results_published_at). */
export const awards = pgTable(
  "awards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    /** e.g. "Winner", "First runner-up", "Best health hack" */
    title: text("title").notNull(),
    /** Display order on /winners, 1 first. */
    rank: integer("rank").notNull(),
    ...timestamps,
  },
  (t) => [unique("awards_team_title_unique").on(t.teamId, t.title), check("awards_rank_positive", sql`${t.rank} > 0`)],
);

/* ─────────────────────── Certificates ─────────────────────── */

export const certificates = pgTable(
  "certificates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public verification code for /verify/[certCode] */
    certCode: text("cert_code").notNull().unique(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    /** Participant certificates belong to a team member (who may never have signed in). */
    teamMemberId: uuid("team_member_id").references(() => teamMembers.id, { onDelete: "set null" }),
    /** Snapshot so verification survives the post-event PII purge. */
    recipientName: text("recipient_name").notNull(),
    category: certificateCategoryEnum("category").notNull(),
    awardTitle: text("award_title"),
    pdfKey: text("pdf_key"),
    issuedAt: tz("issued_at").notNull().defaultNow(),
    revokedAt: tz("revoked_at"),
  },
  (t) => [
    index("certificates_user_id_idx").on(t.userId),
    // Issuing again never duplicates: one per member, category and award; one per staff member and category.
    uniqueIndex("certificates_member_unique")
      .on(t.teamMemberId, t.category, sql`coalesce(award_title, '')`)
      .where(sql`team_member_id is not null`),
    uniqueIndex("certificates_staff_unique").on(t.userId, t.category).where(sql`team_member_id is null and user_id is not null`),
  ],
);

/* ─────────────────────── Relations ─────────────────────── */

export const tracksRelations = relations(tracks, ({ many }) => ({
  addons: many(addons),
  problemStatements: many(problemStatements),
  teams: many(teams),
  rounds: many(rounds),
}));

export const addonsRelations = relations(addons, ({ one }) => ({
  track: one(tracks, { fields: [addons.trackId], references: [tracks.id] }),
}));

export const problemStatementsRelations = relations(problemStatements, ({ one, many }) => ({
  track: one(tracks, { fields: [problemStatements.trackId], references: [tracks.id] }),
  teams: many(teams),
}));

export const teamsRelations = relations(teams, ({ one, many }) => ({
  track: one(tracks, { fields: [teams.trackId], references: [tracks.id] }),
  leader: one(user, { fields: [teams.leaderId], references: [user.id] }),
  problemStatement: one(problemStatements, {
    fields: [teams.problemStatementId],
    references: [problemStatements.id],
  }),
  members: many(teamMembers),
  orders: many(orders),
  submissions: many(submissions),
  evaluations: many(evaluations),
}));

export const teamMembersRelations = relations(teamMembers, ({ one, many }) => ({
  team: one(teams, { fields: [teamMembers.teamId], references: [teams.id] }),
  user: one(user, { fields: [teamMembers.userId], references: [user.id] }),
  entitlements: many(entitlements),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  team: one(teams, { fields: [orders.teamId], references: [teams.id] }),
  payer: one(user, { fields: [orders.payerUserId], references: [user.id] }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  addon: one(addons, { fields: [orderItems.addonId], references: [addons.id] }),
  teamMember: one(teamMembers, { fields: [orderItems.teamMemberId], references: [teamMembers.id] }),
}));

export const entitlementsRelations = relations(entitlements, ({ one }) => ({
  teamMember: one(teamMembers, { fields: [entitlements.teamMemberId], references: [teamMembers.id] }),
  order: one(orders, { fields: [entitlements.orderId], references: [orders.id] }),
}));

export const roundsRelations = relations(rounds, ({ one, many }) => ({
  track: one(tracks, { fields: [rounds.trackId], references: [tracks.id] }),
  submissions: many(submissions),
  evaluations: many(evaluations),
}));

export const submissionsRelations = relations(submissions, ({ one }) => ({
  team: one(teams, { fields: [submissions.teamId], references: [teams.id] }),
  round: one(rounds, { fields: [submissions.roundId], references: [rounds.id] }),
}));

export const evaluationsRelations = relations(evaluations, ({ one }) => ({
  round: one(rounds, { fields: [evaluations.roundId], references: [rounds.id] }),
  team: one(teams, { fields: [evaluations.teamId], references: [teams.id] }),
  judge: one(user, { fields: [evaluations.judgeUserId], references: [user.id] }),
}));

export const certificatesRelations = relations(certificates, ({ one }) => ({
  user: one(user, { fields: [certificates.userId], references: [user.id] }),
  team: one(teams, { fields: [certificates.teamId], references: [teams.id] }),
  teamMember: one(teamMembers, { fields: [certificates.teamMemberId], references: [teamMembers.id] }),
}));

export const awardsRelations = relations(awards, ({ one }) => ({
  team: one(teams, { fields: [awards.teamId], references: [teams.id] }),
}));
