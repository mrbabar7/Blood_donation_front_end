// Quick filters on the hospital directory: a service it offers, or a bed type with at
// least one bed free. Each maps to the server's `service=` or `bed=` parameter.
export const CARE_FILTERS = ["bed:icu", "bed:general", "bed:nicu", "bed:ventilator", "service:opd_consultation", "service:dialysis_session", "service:mri", "service:ct_scan", "service:ultrasound", "service:lab_tests"] as const;

export function careFilterParams(f: string): { bed?: string; service?: string } {
  const [kind, key] = f.split(":");
  if (kind === "bed" && key) return { bed: key };
  if (kind === "service" && key) return { service: key };
  return {};
}

/** Text key of a filter chip. */
export function careFilterLabel(f: string): string {
  const [kind, key] = f.split(":");
  return kind === "bed" ? `freeBed_${key}` : `svc_${key}`;
}
