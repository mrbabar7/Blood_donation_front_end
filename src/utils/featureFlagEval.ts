// Pure flag evaluation, shared by FeatureFlagContext (and unit-tested in plain Node).
export type FlagStatus = "ga" | "beta" | "internal" | "off";
export type Flag = { key: string; status: FlagStatus; rolloutPercent: number };

// Stable 0-99 bucket per (subject, key) so a "beta" flag at 30% doesn't
// flicker on/off for the same user between app opens.
export function bucket(subject: string, key: string): number {
  let hash = 0;
  const str = `${subject}:${key}`;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash % 100;
}

/** An unknown key or a flags outage counts as enabled, so a feature that worked before flags existed never vanishes. */
export function evaluateFlag(flag: Flag | undefined, subject: string, key: string): boolean {
  if (!flag) return true;
  if (flag.status === "off") return false;
  if (flag.status === "ga") return true;
  return bucket(subject, key) < flag.rolloutPercent;
}
