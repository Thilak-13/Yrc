/**
 * The participant journey as data: each step's state, deadline and the one action that moves
 * it forward. Pure (no database), so the dashboard and tests share exactly the same rules.
 * See docs/user-journeys.md for the map this follows.
 */

export type StepState = "done" | "current" | "waiting" | "upcoming";
export type StepKey = "team" | "pay" | "problem" | "abstract" | "pass" | "event";

export type JourneyStep = {
  key: StepKey;
  title: string;
  detail: string;
  state: StepState;
  due?: Date;
  cta?: { href: string; label: string };
};

export type JourneyInput = {
  registration: "NOT_YET_OPEN" | "OPEN" | "CLOSED";
  registrationOpensAt: Date;
  registrationClosesAt: Date;
  eventStartsAt: Date;
  eventDates: string; // e.g. "29–30 January 2027"
  roundOneClosesAt: Date | null;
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
  const eventStep: JourneyStep = {
    key: "event",
    title: "Hackathon day",
    detail: `${j.eventDates} · check in at the gate with your pass, then build for 24 hours.`,
    state: "upcoming",
    due: j.eventStartsAt,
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
      ? { key: "abstract", title: "Idea abstract submitted", detail: "The judges will review it in Round 1.", state: "done" }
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
  return steps;
}

/** The single thing to do next: the first current step, else the first waiting one, else nothing left. */
export function nextStep(steps: JourneyStep[]): JourneyStep | null {
  return steps.find((s) => s.state === "current") ?? steps.find((s) => s.state === "waiting") ?? null;
}
