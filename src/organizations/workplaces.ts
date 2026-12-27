// Where a person works, without any screen: what each branch's line says and where it leads.
import { roleLabelKey, standingView } from "./workspace";

export type Workplace = { id: string; name: string; city: string; isMain: boolean; role: string; pausedBy: "" | "owner" | "platform"; waiting: number | null };
type Org = { type: string; status: string; standing?: string | null; branches?: Workplace[]; role: string; branchRoles?: unknown[] };

/** The line under a branch's name, and what is shown at its end. */
export function branchLine(b: Workplace): { textKey: string; pill: null | { key: string; n?: number; tone: "amber" | "plain" } } {
  if (b.pausedBy) return { textKey: b.pausedBy === "owner" ? "pausedByOwner" : "pausedByTeam", pill: { key: "branchPausedPill", tone: "plain" } };
  if (b.waiting) return { textKey: roleLabelKey(b.role), pill: { key: "branchWaitingPill", n: b.waiting, tone: "amber" } };
  return { textKey: roleLabelKey(b.role), pill: null };
}

/** The line under an organization's name on the Other Services home. */
export function orgLine(o: Org): { roleKey: string; branch: string; more: number } {
  const list = o.branches ?? [];
  const roles = new Set(list.map((b) => b.role));
  return { roleKey: roles.size > 1 ? "rolesDiffer" : roleLabelKey(list[0]?.role ?? o.role), branch: list.length === 1 ? list[0].name : "", more: list.length > 1 ? list.length : 0 };
}

export const verifiedLine = (o: Org & { suspension?: { code?: string | null } | null }): { key: string; ok: boolean } => {
  const s = standingView(o);
  return { key: s.ok ? "orgVerified" : s.labelKey, ok: s.ok };
};

/** Blood banks work branch by branch, so with several the person chooses one first. */
export const mustChoose = (o: Org): boolean => o.type === "bloodbank" && (o.branches ?? []).length > 1;
