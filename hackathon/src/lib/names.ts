const HONORIFIC = /^(dr|prof|mr|mrs|ms|miss|shri|smt|sri)\.?$/i;

/** "Dr. Meera Nair" → "Meera", "sana.iyer@college.in" → "sana.iyer": for greetings and compact lists. */
export function firstName(nameOrEmail: string): string {
  const base = nameOrEmail.includes("@") ? nameOrEmail.split("@")[0] : nameOrEmail;
  const words = base.trim().split(/\s+/).filter(Boolean);
  return words.find((w) => !HONORIFIC.test(w)) ?? words[0] ?? base;
}
