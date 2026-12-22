// Pure helpers for the organization registration wizard (feature F1). No React Native
// imports here, so the rules can be tested with plain Node:
//   node --experimental-strip-types --test tests/organizationWizard.test.ts

export type WizardStep =
  | "organization"
  | "branch"
  | "representative"
  | "documents"
  | "review";

export const WIZARD_STEPS: WizardStep[] = [
  "organization",
  "branch",
  "representative",
  "documents",
  "review",
];

export type MissingItem = { section: string; field: string; message: string };

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type Day = (typeof DAYS)[number];

export type DocumentKind =
  | "licence"
  | "legal_registration"
  | "cnic_front"
  | "cnic_back"
  | "authorization_letter";

// Wizard order of the documents step. The authorization letter is only needed when
// the person applying is not the owner (the server decides the same way).
export const DOCUMENT_ORDER: DocumentKind[] = [
  "licence",
  "legal_registration",
  "cnic_front",
  "cnic_back",
  "authorization_letter",
];

export function documentRequired(
  kind: DocumentKind,
  isOwner: boolean | null | undefined,
): boolean {
  return kind === "authorization_letter" ? isOwner === false : true;
}

/** Which wizard step a missing item is fixed on. The licence fields live on the documents step. */
export function stepForSection(section: string): WizardStep {
  if (section === "organization") return "organization";
  if (section === "branch") return "branch";
  if (section === "representative") return "representative";
  if (section === "licence" || section === "documents") return "documents";
  return "review";
}

/** Missing items grouped by step, keeping wizard order. */
export function missingByStep(
  missing: MissingItem[] | undefined,
): Partial<Record<WizardStep, MissingItem[]>> {
  const out: Partial<Record<WizardStep, MissingItem[]>> = {};
  for (const item of missing ?? []) {
    const step = stepForSection(item.section);
    (out[step] ??= []).push(item);
  }
  return out;
}

/** The first step that still has something missing, or "review" when nothing is. */
export function firstIncompleteStep(missing: MissingItem[] | undefined): WizardStep {
  const grouped = missingByStep(missing);
  return WIZARD_STEPS.find((s) => (grouped[s]?.length ?? 0) > 0) ?? "review";
}

// ---- time of day ----------------------------------------------------------------

/** "09:30" or "9:30" → 570 minutes after midnight, or null. 24-hour clock. */
export function parseClock(text: string | null | undefined): number | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** 570 → "09:30". */
export function formatClock(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isInteger(minutes) || minutes < 0 || minutes > 1439) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ---- dates ----------------------------------------------------------------------

/** "31/12/2027" → "2027-12-31" when it is a real date, else null. Blank → "". */
export function displayDateToIso(text: string | null | undefined): string | null {
  const s = (text ?? "").trim();
  if (!s) return "";
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

/** "2027-12-31" → "31/12/2027". Anything else → "". */
export function isoToDisplayDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

// ---- CNIC -----------------------------------------------------------------------

/** Formats digits as they are typed: 3520212345671 → 35202-1234567-1. */
export function formatCnicInput(text: string): string {
  const digits = (text ?? "").replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

// ---- status ---------------------------------------------------------------------

export type ApplicationStatus = "draft" | "submitted" | "withdrawn";

export type StatusMeta = {
  kind: "ok" | "warn" | "neutral";
  labelKey: "orgStatusDraft" | "orgStatusSubmitted" | "orgStatusWithdrawn";
};

export function statusMeta(status: string): StatusMeta {
  if (status === "submitted") return { kind: "ok", labelKey: "orgStatusSubmitted" };
  if (status === "withdrawn") return { kind: "neutral", labelKey: "orgStatusWithdrawn" };
  return { kind: "warn", labelKey: "orgStatusDraft" };
}

// ---- files ----------------------------------------------------------------------

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const ALLOWED_DOCUMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];

export function formatBytes(bytes: number | null | undefined): string {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

/** Guesses the type from the file name when the picker didn't give one. */
export function mimeFromName(name: string | null | undefined): string | null {
  const ext = /\.([a-z0-9]+)$/i.exec(name ?? "")?.[1]?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return null;
}

/** A reason key when a picked file can't be uploaded, or null when it can. */
export function fileProblem(file: {
  size?: number | null;
  mimeType?: string | null;
  name?: string | null;
}): "orgFileTooLarge" | "orgFileWrongType" | null {
  const type = file.mimeType || mimeFromName(file.name);
  if (!type || !ALLOWED_DOCUMENT_TYPES.includes(type)) return "orgFileWrongType";
  if (file.size != null && file.size > MAX_DOCUMENT_BYTES) return "orgFileTooLarge";
  return null;
}

/** Server field errors ({ field: message }) for one section, or {} when there are none. */
export function fieldErrors(err: any): Record<string, string> {
  const errors = err?.response?.data?.errors;
  return errors && typeof errors === "object" && !Array.isArray(errors) ? errors : {};
}

/** The server's message for a failed call, or the fallback. */
export function errorMessage(err: any, fallback: string): string {
  const msg = err?.response?.data?.message;
  return typeof msg === "string" && msg.trim() ? msg : fallback;
}

export function errorCode(err: any): string | null {
  const code = err?.response?.data?.code;
  return typeof code === "string" ? code : null;
}
