import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { toCsv, type CsvValue } from "@/lib/admin/csv";
import { exportParticipants, exportTeams, getCatering } from "@/lib/admin/stats";
import { getRoundStandings, STAGE_LABEL } from "@/lib/judging/shortlist";
import { rankStandings } from "@/lib/judging/scoring";
import { normaliseRole } from "@/lib/roles";

const KINDS = ["teams", "participants", "catering", "scores"] as const;
type Kind = (typeof KINDS)[number];

const rupees = (paise: number) => (paise / 100).toFixed(2);
const MEAL_LABEL = { LUNCH: "Lunch (29 Jan)", DINNER: "Dinner (29 Jan)", MIDNIGHT_SNACK: "Midnight snacks", BREAKFAST: "Breakfast (30 Jan)" } as const;

async function build(kind: Kind, url: URL): Promise<{ headers: string[]; rows: CsvValue[][] } | null> {
  switch (kind) {
    case "scores": {
      const s = await getRoundStandings(url.searchParams.get("round") ?? "").catch(() => null);
      if (!s) return null;
      const ranked = rankStandings(s.rows, "average", (id) => s.rows.find((r) => r.teamId === id)!.teamCode);
      return {
        headers: ["Rank (average)", "Team code", "Team name", "Problem", "Entered", "Judges", "Average", "Normalised (z)", "Stage", "Scores by judge"],
        rows: ranked.map((r, i) => [
          i + 1, r.teamCode, r.teamName, r.problemCode, r.entered, r.judges, r.average === null ? null : r.average.toFixed(2),
          r.normalised === null ? null : r.normalised.toFixed(3), STAGE_LABEL[r.stage], r.scores.map((x) => `${x.judge}: ${(x.total / 100).toFixed(2)}`).join("; "),
        ]),
      };
    }
    case "teams": {
      const teams = await exportTeams();
      return {
        headers: ["Team code", "Team name", "Track", "Payment", "Stage", "Members", "Checked in", "Lead", "Lead email", "Lead phone", "Institution", "Problem", "Abstract locked", "Paid (INR)", "Registered at"],
        rows: teams.map((t) => [
          t.teamCode, t.name, t.trackName, t.paymentStatus, t.stageStatus, t.memberCount, t.checkedIn, t.leaderName, t.leaderEmail,
          t.leaderPhone, t.institution, t.problemCode, t.abstractLocked, rupees(t.paidTotalPaise), t.createdAt,
        ]),
      };
    }
    case "participants": {
      const people = await exportParticipants();
      return {
        headers: ["Team code", "Team name", "Track", "Team payment", "Role", "Full name", "Email", "Phone", "Institution", "Food", "T-shirt", "GitHub", "Signed in", "Checked in", "Entitlements"],
        rows: people.map((p) => [
          p.teamCode, p.teamName, p.trackName, p.paymentStatus, p.isLeader ? "Lead" : "Member", p.fullName, p.email, p.phone,
          p.institution, p.dietaryPref, p.tshirtSize, p.githubUsername, p.signedIn, p.checkedIn, p.entitlements,
        ]),
      };
    }
    case "catering": {
      const c = await getCatering();
      return {
        headers: ["Meal", "Veg", "Non-veg", "Jain", "Not specified", "Total", "Served so far"],
        rows: [
          ...c.meals.map((m) => [MEAL_LABEL[m.meal], m.VEG, m.NON_VEG, m.JAIN, m.UNSPECIFIED, m.total, m.redeemed]),
          ["All paid participants", c.participants.VEG, c.participants.NON_VEG, c.participants.JAIN, c.participants.UNSPECIFIED, c.participants.total, null],
        ],
      };
    }
  }
}

export async function GET(req: Request, ctx: RouteContext<"/api/admin/export/[kind]">) {
  const session = await auth.api.getSession({ headers: req.headers });
  // 404 for everyone who isn't an admin, so the endpoint doesn't reveal it exists.
  if (!session || normaliseRole(session.user.role) !== "ADMIN") return NextResponse.json({ error: "not found" }, { status: 404 });

  const { kind } = await ctx.params;
  if (!(KINDS as readonly string[]).includes(kind)) return NextResponse.json({ error: "not found" }, { status: 404 });

  const url = new URL(req.url);
  if (kind === "scores" && !/^[0-9a-f-]{36}$/i.test(url.searchParams.get("round") ?? "")) return NextResponse.json({ error: "not found" }, { status: 404 });
  const built = await build(kind as Kind, url);
  if (!built) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { headers, rows } = built;
  const date = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD
  return new NextResponse(toCsv(headers, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="yrc27-${kind}-${date}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
