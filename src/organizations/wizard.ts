// Pure helpers for the organization registration wizard (feature F1). No React Native
// imports here, so the rules can be tested with plain Node:
//   node --experimental-strip-types --test tests/organizationWizard.test.ts

import type { PickedFile } from "../api/organizations";

export type WizardStep =
  | "organization"
  | "branch"
  | "representative"
  | "documents"
  // Only on the new blood bank form.
  | "licence"
  | "services"
  | "review";

export const WIZARD_STEPS: WizardStep[] = [
  "organization",
  "branch",
  "representative",
  "documents",
  "review",
];

/** The steps of the new blood bank form: each document is asked for beside the facts it proves. */
export const BLOOD_STEPS: WizardStep[] = ["organization", "branch", "licence", "representative", "services", "review"];
/** The version of the new blood bank form, as the server numbers it. */
export const BLOOD_FORM = 2;

export const stepsOf = (form?: number | null): WizardStep[] => (form === BLOOD_FORM ? BLOOD_STEPS : WIZARD_STEPS);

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

const BLOOD_DOCUMENT_STEP: Record<string, WizardStep> = {
  licence: "licence",
  legal_registration: "organization",
  cnic_front: "representative",
  cnic_back: "representative",
  authorization_letter: "representative",
};

/** Which step one item is fixed on, on either form. */
export function stepForItem(item: { section: string; field: string }, form?: number | null): WizardStep {
  if (form !== BLOOD_FORM) return stepForSection(item.section);
  if (item.section === "documents") return BLOOD_DOCUMENT_STEP[item.field] ?? "review";
  if (item.section === "branch") return ["hours", "operatingDays"].includes(item.field) ? "services" : "branch";
  if (item.section === "licence" || item.section === "doctor") return "licence";
  if (item.section === "services") return "services";
  return stepForSection(item.section);
}

/** The documents asked for on a step. */
export function documentsOnStep(step: WizardStep, form: number | null | undefined, isOwner: boolean | null | undefined): DocumentKind[] {
  const here = form === BLOOD_FORM ? DOCUMENT_ORDER.filter((k) => BLOOD_DOCUMENT_STEP[k] === step) : step === "documents" ? DOCUMENT_ORDER : [];
  return here.filter((k) => documentRequired(k, isOwner));
}

/** Missing items grouped by step, keeping wizard order. */
export function missingByStep(
  missing: MissingItem[] | undefined,
  form?: number | null,
): Partial<Record<WizardStep, MissingItem[]>> {
  const out: Partial<Record<WizardStep, MissingItem[]>> = {};
  for (const item of missing ?? []) {
    const step = stepForItem(item, form);
    (out[step] ??= []).push(item);
  }
  return out;
}

/** The first step that still has something missing, or "review" when nothing is. */
export function firstIncompleteStep(missing: MissingItem[] | undefined, form?: number | null): WizardStep {
  const grouped = missingByStep(missing, form);
  return stepsOf(form).find((s) => (grouped[s]?.length ?? 0) > 0) ?? "review";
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

export type ApplicationStatus =
  | "draft"
  | "submitted"
  | "in_review"
  | "changes_requested"
  | "approved"
  | "rejected"
  | "withdrawn";

export type StatusLabelKey =
  | "orgStatusDraft"
  | "orgStatusSubmitted"
  | "orgStatusInReview"
  | "orgStatusChangesRequested"
  | "orgStatusApproved"
  | "orgStatusRejected"
  | "orgStatusSuspended"
  | "orgStatusLicenceExpired"
  | "orgStatusPaused"
  | "orgStatusWithdrawn";

export type StatusMeta = {
  kind: "ok" | "warn" | "neutral";
  /** A name from src/theme/materialSymbolPaths.ts. */
  icon: "hourglass" | "editNote" | "verified" | "block" | "cancel" | "warning";
  labelKey: StatusLabelKey;
};

/**
 * How an application's status is shown. An approved application whose blood bank was
 * later suspended (for example, an expired licence) shows as suspended.
 * `standing` is given for blood banks, where an expired licence and a pause are shown
 * apart from a suspension.
 */
export function statusMeta(status: string, organizationStatus?: string | null, standing?: string | null): StatusMeta {
  if (status === "approved" && standing === "licence_expired")
    return { kind: "warn", icon: "warning", labelKey: "orgStatusLicenceExpired" };
  if (status === "approved" && standing === "paused")
    return { kind: "warn", icon: "warning", labelKey: "orgStatusPaused" };
  if (status === "approved" && organizationStatus === "suspended")
    return { kind: "warn", icon: "warning", labelKey: "orgStatusSuspended" };
  switch (status) {
    case "submitted":
      return { kind: "ok", icon: "hourglass", labelKey: "orgStatusSubmitted" };
    case "in_review":
      return { kind: "ok", icon: "hourglass", labelKey: "orgStatusInReview" };
    case "changes_requested":
      return { kind: "warn", icon: "editNote", labelKey: "orgStatusChangesRequested" };
    case "approved":
      return { kind: "ok", icon: "verified", labelKey: "orgStatusApproved" };
    case "rejected":
      return { kind: "warn", icon: "cancel", labelKey: "orgStatusRejected" };
    case "withdrawn":
      return { kind: "neutral", icon: "block", labelKey: "orgStatusWithdrawn" };
    default:
      return { kind: "warn", icon: "editNote", labelKey: "orgStatusDraft" };
  }
}

/** Statuses the applicant can still change: a draft, or one sent back for corrections. */
export const isEditableStatus = (status: string) => status === "draft" || status === "changes_requested";

// ---- corrections ------------------------------------------------------------------

export type EditableItem = { section: string; field: string };

/**
 * Wizard form fields → the server section and field a reviewer can send back.
 * Opening hours are sent back as one item ("branch.hours").
 */
export const FORM_FIELD_ITEM: Record<string, EditableItem> = {
  legalName: { section: "organization", field: "legalName" },
  tradingName: { section: "organization", field: "tradingName" },
  legalForm: { section: "organization", field: "legalForm" },
  registrationNumber: { section: "organization", field: "registrationNumber" },
  registrationAuthority: { section: "organization", field: "registrationAuthority" },
  branchName: { section: "branch", field: "name" },
  phone: { section: "branch", field: "phone" },
  province: { section: "branch", field: "province" },
  city: { section: "branch", field: "city" },
  fullAddress: { section: "branch", field: "fullAddress" },
  location: { section: "branch", field: "location" },
  open24h: { section: "branch", field: "hours" },
  opensAt: { section: "branch", field: "hours" },
  closesAt: { section: "branch", field: "hours" },
  operatingDays: { section: "branch", field: "operatingDays" },
  fullName: { section: "representative", field: "fullName" },
  designation: { section: "representative", field: "designation" },
  cnic: { section: "representative", field: "cnic" },
  isOwner: { section: "representative", field: "isOwner" },
  licenceNumber: { section: "licence", field: "number" },
  issueDate: { section: "licence", field: "issueDate" },
  expiryDate: { section: "licence", field: "expiryDate" },
  licenceKind: { section: "licence", field: "kind" },
  doctorName: { section: "doctor", field: "fullName" },
  pmdcNumber: { section: "doctor", field: "pmdcNumber" },
  components: { section: "services", field: "components" },
  facilities: { section: "services", field: "facilities" },
  // Whether it belongs to a hospital is sent back together with the hospital's name.
  hospitalBased: { section: "services", field: "parentHospital" },
  parentHospital: { section: "services", field: "parentHospital" },
  email: { section: "services", field: "email" },
  website: { section: "services", field: "website" },
  secondPhone: { section: "services", field: "secondPhone" },
};

/**
 * Whether a form field may change. Everything can change in a draft (items === null);
 * while corrections are requested only the items the reviewer sent back can.
 */
export function formFieldOpen(items: EditableItem[] | null | undefined, formField: string): boolean {
  if (!items) return true;
  const item = FORM_FIELD_ITEM[formField];
  if (!item) return false;
  // The doctor's name and number go together, so sending back one opens both.
  return items.some((i) => i.section === item.section && (i.section === "doctor" || i.field === item.field));
}

/** Whether a document may be replaced. */
export function documentOpen(items: EditableItem[] | null | undefined, kind: string): boolean {
  if (!items) return true;
  return items.some((i) => i.section === "documents" && i.field === kind);
}

/** The wizard steps that have something to correct, in order, then the review step. */
export function correctionSteps(items: EditableItem[] | null | undefined, form?: number | null): WizardStep[] {
  if (!items) return stepsOf(form);
  const needed = new Set(items.map((i) => stepForItem(i, form)));
  return stepsOf(form).filter((s) => s === "review" || needed.has(s));
}

const ITEM_LABEL: Record<string, string> = {
  "organization.legalName": "legalName",
  "organization.tradingName": "tradingName",
  "organization.legalForm": "legalForm",
  "organization.registrationNumber": "registrationNumber",
  "organization.registrationAuthority": "registrationAuthority",
  "branch.name": "branchName",
  "branch.phone": "branchPhone",
  "branch.province": "province",
  "branch.city": "city",
  "branch.fullAddress": "address",
  "branch.location": "mapPin",
  "branch.hours": "openingHours",
  "branch.operatingDays": "openingDays",
  "representative.fullName": "fullName",
  "representative.designation": "designation",
  "representative.cnic": "cnic",
  "representative.isOwner": "areYouOwner",
  "licence.number": "licenceNumber",
  "licence.issueDate": "issueDate",
  "licence.expiryDate": "expiryDate",
  "licence.kind": "licenceKind",
  "doctor.fullName": "doctorName",
  "doctor.pmdcNumber": "pmdcNumber",
  "services.components": "bloodComponents",
  "services.facilities": "bloodFacilities",
  "services.parentHospital": "parentHospital",
  "services.email": "publicEmail",
  "services.website": "website",
  "services.secondPhone": "secondPhone",
  "documents.licence": "docLicence",
  "documents.legal_registration": "docLegalRegistration",
  "documents.cnic_front": "docCnicFront",
  "documents.cnic_back": "docCnicBack",
  "documents.authorization_letter": "docAuthorization",
};

/** The translation key that names a sent-back item, or null for an unknown one. */
export function correctionLabelKey(item: EditableItem): string | null {
  return ITEM_LABEL[`${item.section}.${item.field}`] ?? null;
}

/** The text key for something still missing. Null: show the server's own words. */
export function missingTextKey(item: MissingItem): string | null {
  const id = `${item.section}.${item.field}`;
  // The same field can be empty or wrong; the server says which in its message.
  if (id === "licence.expiryDate" && /expired/i.test(item.message)) return "missingLicenceExpired";
  if (id === "branch.hours" && /differ/i.test(item.message)) return "missingHoursSame";
  return ITEM_LABEL[id] ?? null;
}

/** A date and time in the phone's own time zone: "23/12/2026, 15:00". */
/** "24/12/2026" */
export const formatDay = (iso: string | null | undefined): string => formatWhen(iso).split(",")[0];

export function formatWhen(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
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

export type FileProblem = "orgFileTooLarge" | "orgFileWrongType" | "orgFileEmpty" | "orgFileUnreadable";

/** What a file really is, by its first bytes, as the server decides it. Null: none of the types we take. */
export function typeFromBytes(b: ArrayLike<number>): string | null {
  const is = (at: number, ...bytes: number[]) => bytes.every((x, i) => b[at + i] === x);
  if (is(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (is(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (is(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

export const isImage = (mimeType?: string): boolean => !!mimeType && mimeType.startsWith("image/");

const BAD_FILE: Record<string, FileProblem> = { FILE_TOO_LARGE: "orgFileTooLarge", BAD_FILE_TYPE: "orgFileWrongType", FILE_REQUIRED: "orgFileUnreadable", BAD_FILE: "orgFileUnreadable", BAD_UPLOAD: "orgFileUnreadable" };
/** Why the server refused the file itself, so only another file can help. Null: sending it again can work. */
export const badFile = (err: unknown): FileProblem | null => BAD_FILE[errorCode(err) ?? ""] ?? ((err as any)?.response?.status === 413 ? "orgFileTooLarge" : null);

/** A file that wasn't taken. `file` is kept only when sending the same one again can work. */
export type FailedUpload = { message: string; name: string; file?: PickedFile };

/** A reason key when a picked file can't be uploaded, or null when it can. */
export function fileProblem(file: {
  size?: number | null;
  mimeType?: string | null;
  name?: string | null;
}): FileProblem | null {
  if (file.size === 0) return "orgFileEmpty";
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

export const DAY_TEXT = { Mon: "dayMon", Tue: "dayTue", Wed: "dayWed", Thu: "dayThu", Fri: "dayFri", Sat: "daySat", Sun: "daySun" } as const;
