import { eq } from "drizzle-orm";
import { db } from "./index";
import * as schema from "./schema";
import { seed } from "./seed";
import { isLocalDemo } from "@/lib/demo";
import { startCheckout, fulfilOrder } from "@/lib/billing/checkout";

async function main() {
if (!isLocalDemo()) throw new Error("Demo seed requires LOCAL_DEMO_MODE=true, a local app URL, and local hackathon_demo database outside production.");

await seed(db);
for (const track of await db.select().from(schema.tracks)) {
  await db.update(schema.tracks).set({ description: track.slug === "health-humanitarian" ? "Demo track: prototype tools for donor coordination, first-aid information or community support. Sample fee: ₹1,000 per team before sample GST." : "Demo track: build an accessible, sustainable campus service. Sample fee: ₹300 per member before sample GST." }).where(eq(schema.tracks.id, track.id));
}
for (const problem of await db.select().from(schema.problemStatements)) {
  await db.update(schema.problemStatements).set({ descriptionMarkdown: `Demo challenge: ${problem.title}.\n\nBuild a working prototype with fictional data. Explain the intended users, demonstrate the core journey, and describe how you would measure its usefulness. Include setup instructions and known limitations with your submission.\n\nThis sample brief is provided for testing the platform; it is not an approved competition problem.` }).where(eq(schema.problemStatements.id, problem.id));
}
const now = Date.now();
await db.update(schema.eventSettings).set({
  tagline: "Demo event — fictional teams, sample fees and simulated payments.",
  registrationOpensAt: new Date(now - 86_400_000), registrationClosesAt: new Date(now + 7 * 86_400_000),
  startsAt: new Date(now + 8 * 86_400_000), endsAt: new Date(now + 9 * 86_400_000),
}).where(eq(schema.eventSettings.id, 1));

const people = [
  { id: "demo-admin", name: "Demo Organiser", email: "admin@example.test", role: "ADMIN" as const },
  { id: "demo-volunteer", name: "Demo Volunteer", email: "volunteer@example.test", role: "VOLUNTEER" as const },
  { id: "demo-judge", name: "Demo Judge", email: "judge@example.test", role: "JUDGE" as const },
  { id: "demo-mentor", name: "Demo Mentor", email: "mentor@example.test", role: "MENTOR" as const },
  { id: "demo-lead", name: "Demo Asha", email: "asha@example.test", role: "PARTICIPANT" as const },
  { id: "demo-member", name: "Demo Ravi", email: "ravi@example.test", role: "PARTICIPANT" as const },
];
for (const p of people) await db.insert(schema.user).values({ ...p, emailVerified: true }).onConflictDoNothing();
const [existing] = await db.select().from(schema.teams).where(eq(schema.teams.inviteCode, "DEMOTEAM"));
if (!existing) {
  const [track] = await db.select().from(schema.tracks).where(eq(schema.tracks.slug, "health-humanitarian"));
  const [team] = await db.insert(schema.teams).values({ name: "Demo Care Connect", teamCode: "YRC27-900001", trackId: track.id, leaderId: "demo-lead", inviteCode: "DEMOTEAM" }).returning();
  const members = await db.insert(schema.teamMembers).values(people.slice(4).map((p, i) => ({ teamId: team.id, userId: p.id, fullName: p.name, email: p.email, institution: "Demo College", isLeader: i === 0, dietaryPref: "VEG" as const, tshirtSize: "M" }))).returning();
  const [lunch] = await db.select().from(schema.addons).where(eq(schema.addons.slug, "lunch-day1"));
  const order = await startCheckout("demo-lead", members.map((m) => ({ addonId: lunch.id, teamMemberId: m.id, qty: 1 })));
  await fulfilOrder({ razorpayOrderId: order.razorpayOrderId, razorpayPaymentId: `sim_demo_${team.id}` });
}
// Open practice windows relative to launch time; keep a separate closed review for judges.
for (const round of await db.select().from(schema.rounds)) {
  if (round.orderIndex <= 3) await db.update(schema.rounds).set({ opensAt: new Date(now - 86_400_000), closesAt: new Date(now + round.orderIndex * 86_400_000) }).where(eq(schema.rounds.id, round.id));
}
const [demoTeam] = await db.select().from(schema.teams).where(eq(schema.teams.inviteCode, "DEMOTEAM"));
const [template] = await db.select().from(schema.rounds).where(eq(schema.rounds.trackId, demoTeam.trackId));
await db.insert(schema.rounds).values({ trackId: demoTeam.trackId, orderIndex: 4, name: "Demo review — closed practice round", opensAt: new Date(now - 3 * 86_400_000), closesAt: new Date(now - 86_400_000), isBlindJudging: true, rubricJson: template.rubricJson }).onConflictDoNothing();
const review = (await db.select().from(schema.rounds)).find((r) => r.trackId === demoTeam.trackId && r.orderIndex === 4)!;
await db.insert(schema.submissions).values({ teamId: demoTeam.id, roundId: review.id, liveDemoUrl: "https://example.com", notes: "Fictional demonstration entry for judging practice. No real participant data or project is included.", submittedByUserId: "demo-lead" }).onConflictDoNothing();
console.log("Demo ready: admin, volunteer, judge, mentor, asha, ravi @example.test. Sign in with an email code printed by the development server.");
process.exit(0);
}
main().catch((error) => { console.error(error); process.exit(1); });
