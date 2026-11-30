/**
 * The participant journey as data: each step's state, deadline and the one action that moves
 * it forward. Pure (no database), so the dashboard and tests share exactly the same rules.
 * See docs/user-journeys.md for the map this follows.
 */

export type StepState = "done" | "current" | "waiting" | "upcoming";
export type StepKey = "team" | "pay" | "problem" | "abstract" | "pass" | "event" | "build";

export type JourneyStep = {
  key: StepKey;
  title: string;
  detail: string;
  state: StepState;
  due?: Date;
  /** How the due date reads in the tracker: "By" (default), "On" or "Opens"/"Closes". */
  dueLabel?: "By" | "On" | "Opens" | "Closes";
  /** Show the time as well as the date (build rounds last a couple of hours). */
  dueWithTime?: boolean;
  cta?: { href: string; label: string };
};

/** A round as the journey needs it (see src/lib/submissions/submissions.ts getTeamRounds). */
export type JourneyRound = {
  orderIndex: number;
  name: string;
  opensAt: Date;
  closesAt: Date;
  phase: "UPCOMING" | "OPEN" | "CLOSED";
  entered: boolean;
  outcome: "PENDING" | "ADVANCED" | "NOT_ADVANCED";
  blocker: string | null;
};

export type JourneyInput = {
  registration: "NOT_YET_OPEN" | "OPEN" | "CLOSED";
  registrationOpensAt: Date;
  registrationClosesAt: Date;
  eventStartsAt: Date;
  eventDates: string; // e.g. "29–30 January 2027"
  roundOneClosesAt: Date | null;
  /** The clock, rounds and elimination drive the event-day steps; without them the journey ends at "Hackathon day". */
  now?: Date;
  rounds?: JourneyRound[];
  eliminated?: boolean;
  team: null | {
    code: string;
    trackName: string;
    paid: boolean;
    isLeader: boolean;
    leadName: string;
    problem: { code: string; title: string } | null;
    abstractLockedAt: Date | null;
  };
};

export function buildJourney(j: JourneyInput): JourneyStep[] {
  const t = j.team;
  const started = j.now !== undefined && j.now >= j.eventStartsAt;
  const eventStep: JourneyStep = {
    key: "event",
    title: "Hackathon day",
    detail: started ? `${j.eventDates} · you're in. Build, submit and pitch!` : `${j.eventDates} · check in at the gate with your pass, then build for 24 hours.`,
    state: started && t?.paid ? "done" : "upcoming",
    due: j.eventStartsAt,
    dueLabel: "On",
  };

  if (!t) {
    const teamStep: JourneyStep =
      j.registration === "OPEN"
        ? {
            key: "team",
            title: "Create or join a team",
            detail: "Start a team as its lead, or join with the invite link your lead shares.",
            state: "current",
            due: j.registrationClosesAt,
            cta: { href: "/dashboard/team/new", label: "Create a team" },
          }
        : {
            key: "team",
            title: "Create or join a team",
            detail: j.registration === "CLOSED" ? "Registration has closed." : "Registration hasn't opened yet. You're signed in, so you can start as soon as it does.",
            state: "upcoming",
            due: j.registration === "CLOSED" ? undefined : j.registrationOpensAt,
          };
    return [
      teamStep,
      { key: "pay", title: "Pay for your team", detail: "The team lead pays once for everyone.", state: "upcoming" },
      { key: "problem", title: "Choose a problem statement", detail: "Opens once your team has paid.", state: "upcoming" },
      { key: "abstract", title: "Submit your idea abstract", detail: "After choosing a problem.", state: "upcoming" },
      { key: "pass", title: "Get your QR pass", detail: "Ready once your team has paid.", state: "upcoming" },
      eventStep,
    ];
  }

  const steps: JourneyStep[] = [{ key: "team", title: "Team registered", detail: `${t.code} · ${t.trackName}`, state: "done" }];

  steps.push(
    t.paid
      ? { key: "pay", title: "Payment complete", detail: "Your receipt is ready to download.", state: "done" }
      : t.isLeader
        ? {
            key: "pay",
            title: "Pay for your team",
            detail: "Choose meals and extras for each member, then pay once for the whole team.",
            state: j.registration === "CLOSED" ? "upcoming" : "current",
            due: j.registrationClosesAt,
            cta: j.registration === "CLOSED" ? undefined : { href: "/dashboard/checkout", label: "Choose add-ons & pay" },
          }
        : { key: "pay", title: "Payment", detail: `Waiting for ${t.leadName} to pay for the team.`, state: "waiting", due: j.registrationClosesAt },
  );

  steps.push(
    t.problem
      ? { key: "problem", title: "Problem statement chosen", detail: `${t.problem.code} · ${t.problem.title}`, state: "done" }
      : !t.paid
        ? { key: "problem", title: "Choose a problem statement", detail: "Opens once your team has paid.", state: "upcoming", due: j.roundOneClosesAt ?? undefined }
        : t.isLeader
          ? {
              key: "problem",
              title: "Choose a problem statement",
              detail: "Pick the challenge your team will build for. Places on each problem are limited.",
              state: "current",
              due: j.roundOneClosesAt ?? undefined,
              cta: { href: "/dashboard/problems", label: "Choose a problem" },
            }
          : {
              key: "problem",
              title: "Problem statement",
              detail: `${t.leadName} picks the problem for the team.`,
              state: "waiting",
              due: j.roundOneClosesAt ?? undefined,
              cta: { href: "/dashboard/problems", label: "See the problems" },
            },
  );

  steps.push(
    t.abstractLockedAt
      ? { key: "abstract", title: "Idea abstract submitted", detail: abstractOutcome(j.rounds), state: "done" }
      : !t.problem
        ? { key: "abstract", title: "Submit your idea abstract", detail: "After choosing a problem.", state: "upcoming", due: j.roundOneClosesAt ?? undefined }
        : t.isLeader
          ? {
              key: "abstract",
              title: "Submit your idea abstract",
              detail: "Explain what you'll build in 300–3,000 characters, then lock it in.",
              state: "current",
              due: j.roundOneClosesAt ?? undefined,
              cta: { href: "/dashboard/abstract", label: "Write the abstract" },
            }
          : {
              key: "abstract",
              title: "Idea abstract",
              detail: `${t.leadName} submits the abstract for the team.`,
              state: "waiting",
              due: j.roundOneClosesAt ?? undefined,
              cta: { href: "/dashboard/abstract", label: "Read the draft" },
            },
  );

  steps.push(
    t.paid
      ? { key: "pass", title: "QR pass ready", detail: "Show it at the gate and the food counter.", state: "done", cta: { href: "/dashboard/pass", label: "Open my QR pass" } }
      : { key: "pass", title: "Get your QR pass", detail: "Ready once your team has paid.", state: "upcoming" },
  );

  steps.push(eventStep);
  const build = (j.rounds ?? []).filter((r) => r.orderIndex > 1);
  if (t.paid && build.length) steps.push(buildStep(build, Boolean(j.eliminated)));
  return steps;
}

function abstractOutcome(rounds: JourneyRound[] | undefined): string {
  const outcome = rounds?.find((r) => r.orderIndex === 1)?.outcome;
  if (outcome === "ADVANCED") return "Shortlisted in Round 1. You're through!";
  if (outcome === "NOT_ADVANCED") return "Not shortlisted in Round 1 this time.";
  return "The judges will review it in Round 1.";
}

/** The build rounds on event day: submit while one is open, see when the next opens, then results. */
function buildStep(build: JourneyRound[], eliminated: boolean): JourneyStep {
  const cta = (label: string) => ({ href: "/dashboard/submissions", label });
  if (eliminated) {
    return { key: "build", title: "Shortlist results", detail: "Your team wasn't shortlisted to continue this time. Thank you for building with us!", state: "done", cta: cta("See your entries") };
  }
  const open = build.find((r) => r.phase === "OPEN" && !r.blocker);
  if (open) {
    return {
      key: "build",
      title: `Submit for ${open.name}`,
      detail: open.entered ? "Your entry is saved. Keep improving it until the deadline." : "Add your repository, demo, deck or video before the deadline.",
      state: "current",
      due: open.closesAt,
      dueLabel: "Closes",
      dueWithTime: true,
      cta: cta(open.entered ? "Update your entry" : "Submit your entry"),
    };
  }
  const next = build.find((r) => r.phase === "UPCOMING" && !r.blocker);
  if (next) {
    return { key: "build", title: "Build and submit", detail: `${next.name} is next.`, state: "upcoming", due: next.opensAt, dueLabel: "Opens", dueWithTime: true, cta: cta("See the rounds") };
  }
  const held = build.find((r) => r.phase !== "CLOSED" && r.blocker);
  if (held) return { key: "build", title: "Shortlist results", detail: held.blocker!, state: "done", cta: cta("See your entries") };
  const entered = build.some((r) => r.entered);
  return {
    key: "build",
    title: entered ? "Entries submitted" : "Build rounds closed",
    detail: entered ? "The judges are reviewing your work. Results appear on the submissions page." : "The build rounds have closed.",
    state: "done",
    cta: cta("See your entries"),
  };
}

/** The single thing to do next: the first current step, else the first waiting one, else nothing left. */
export function nextStep(steps: JourneyStep[]): JourneyStep | null {
  return steps.find((s) => s.state === "current") ?? steps.find((s) => s.state === "waiting") ?? null;
}
