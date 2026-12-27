// The registration form as data: from an application to the inputs, and from the inputs to
// what the server saves, one section at a time. No React Native imports, so it is tested
// with plain Node (tests/organizationRegistration.test.ts).
import type { OrganizationApplication, SectionName } from "../api/organizations";
import type { TrackStep } from "./bloodRequests";
import {
  BLOOD_FORM,
  FORM_FIELD_ITEM,
  displayDateToIso,
  documentsOnStep,
  formatClock,
  isoToDisplayDate,
  parseClock,
  type Day,
  type DocumentKind,
  type WizardStep,
} from "./wizard";

export type BloodServicesForm = {
  components: string[];
  facilities: string[];
  hospitalBased: boolean | null;
  parentHospital: string;
  email: string;
  website: string;
  secondPhone: string;
};
export type DoctorForm = { doctorName: string; pmdcNumber: string };

export type RegistrationForm = BloodServicesForm &
  DoctorForm & {
    legalName: string;
    tradingName: string;
    legalForm: string;
    registrationNumber: string;
    registrationAuthority: string;
    branchName: string;
    phone: string;
    province: string;
    city: string;
    fullAddress: string;
    location: { latitude: number; longitude: number } | null;
    open24h: boolean;
    opensAt: string;
    closesAt: string;
    operatingDays: Day[];
    fullName: string;
    designation: string;
    cnic: string;
    isOwner: boolean | null;
    licenceNumber: string;
    issueDate: string;
    expiryDate: string;
    licenceKind: string;
  };

type Services = NonNullable<OrganizationApplication["services"]>;
type Doctor = NonNullable<OrganizationApplication["doctor"]>;

export const servicesFormFrom = (s: Services | null | undefined): BloodServicesForm => ({
  components: s?.components ?? [],
  facilities: s?.facilities ?? [],
  hospitalBased: typeof s?.hospitalBased === "boolean" ? s.hospitalBased : null,
  parentHospital: s?.parentHospital ?? "",
  email: s?.email ?? "",
  website: s?.website ?? "",
  secondPhone: s?.secondPhone ?? "",
});

export const doctorFormFrom = (x: Doctor | null | undefined): DoctorForm => ({ doctorName: x?.fullName ?? "", pmdcNumber: x?.pmdcNumber ?? "" });

export const servicesPayload = (f: BloodServicesForm) => ({
  components: f.components,
  facilities: f.facilities,
  hospitalBased: f.hospitalBased,
  // The name is only kept for a blood bank inside a hospital.
  parentHospital: f.hospitalBased ? f.parentHospital : "",
  email: f.email,
  website: f.website,
  secondPhone: f.secondPhone,
});

export const doctorPayload = (f: DoctorForm) => ({ fullName: f.doctorName, pmdcNumber: f.pmdcNumber });

export function registrationFormFrom(app: OrganizationApplication): RegistrationForm {
  const o = app.organization ?? {};
  const b = app.branch ?? {};
  const r = app.representative ?? {};
  const l = app.licence ?? {};
  return {
    legalName: o.legalName ?? "",
    tradingName: o.tradingName ?? "",
    legalForm: o.legalForm ?? "",
    registrationNumber: o.registrationNumber ?? "",
    registrationAuthority: o.registrationAuthority ?? "",
    branchName: b.name ?? "",
    phone: b.phone ?? "",
    province: b.province ?? "",
    city: b.city ?? "",
    fullAddress: b.fullAddress ?? "",
    location: b.location ?? null,
    open24h: b.open24h === true,
    opensAt: formatClock(b.openMinutes),
    closesAt: formatClock(b.closeMinutes),
    operatingDays: (b.operatingDays ?? []) as Day[],
    fullName: r.fullName ?? "",
    designation: r.designation ?? "",
    cnic: r.cnic ?? "",
    isOwner: typeof r.isOwner === "boolean" ? r.isOwner : null,
    licenceNumber: l.number ?? "",
    issueDate: isoToDisplayDate(l.issueDate),
    expiryDate: isoToDisplayDate(l.expiryDate),
    licenceKind: l.kind ?? "",
    ...servicesFormFrom(app.services),
    ...doctorFormFrom(app.doctor),
  };
}

export type Field = keyof RegistrationForm;

/** Where a blood bank's application stands, from sending it to being open. */
export function reviewSteps(app: OrganizationApplication): TrackStep[] {
  const { progress, video } = app.review ?? {};
  const checked = !!progress && progress.passed >= progress.total;
  const seen = video?.status === "passed";
  const steps: TrackStep[] = [
    { key: app.resubmittedAt ? "bsSentAgain" : "bsSubmitted", state: "done", at: app.resubmittedAt ?? app.submittedAt },
    { key: "bsChecks", state: checked ? "done" : "next", hint: "bsChecksPassed", values: progress ?? { passed: 0, total: 5 } },
    { key: "bsVideo", state: seen ? "done" : "next", ...(video?.status === "scheduled" ? { at: video.scheduledAt } : { hint: seen ? "bsVideoDone" : video ? "bsVideoAgain" : "bsVideoHint" }) },
    { key: "bsApproval", state: "next", hint: "bsApprovalHint" },
    { key: "bsOpen", state: "next", hint: "bsOpenHint" },
  ];
  const now = steps.find((s) => s.state !== "done");
  if (now) now.state = "now";
  return steps;
}

/** The section a form field is saved in. */
export const sectionOf = (field: Field): SectionName => FORM_FIELD_ITEM[field].section as SectionName;

/** The sections a step saves, in the order they are saved. */
export function sectionsOfStep(step: WizardStep, form?: number | null): SectionName[] {
  if (step === "review") return [];
  if (form !== BLOOD_FORM) return [step === "documents" ? "licence" : (step as SectionName)];
  if (step === "licence") return ["licence", "doctor"];
  if (step === "services") return ["services", "branch"];
  return [step as SectionName];
}

/** After one section is saved: its fields as the server kept them, everything else as typed. */
export function mergeSaved(typed: RegistrationForm, saved: OrganizationApplication, section: SectionName): RegistrationForm {
  const fresh = registrationFormFrom(saved);
  const out: Record<string, unknown> = { ...typed };
  for (const k of Object.keys(fresh) as Field[]) if (sectionOf(k) === section) out[k] = fresh[k];
  return out as RegistrationForm;
}

export type LocalErrors = Partial<Record<Field, "invalidTime" | "invalidDate">>;

/** What is sent to save one section, or the text key of what can't be read. */
export function sectionPayload(section: SectionName, f: RegistrationForm, form?: number | null): { data: Record<string, unknown>; local: LocalErrors } {
  const local: LocalErrors = {};
  switch (section) {
    case "organization":
      return {
        local,
        data: {
          legalName: f.legalName,
          tradingName: f.tradingName,
          legalForm: f.legalForm,
          registrationNumber: f.registrationNumber,
          registrationAuthority: f.registrationAuthority,
        },
      };
    case "branch": {
      const open = f.opensAt.trim() ? parseClock(f.opensAt) : null;
      const close = f.closesAt.trim() ? parseClock(f.closesAt) : null;
      if (!f.open24h && f.opensAt.trim() && open === null) local.opensAt = "invalidTime";
      if (!f.open24h && f.closesAt.trim() && close === null) local.closesAt = "invalidTime";
      return {
        local,
        data: {
          name: f.branchName,
          phone: f.phone,
          province: f.province,
          city: f.city,
          fullAddress: f.fullAddress,
          location: f.location,
          open24h: f.open24h,
          openMinutes: f.open24h ? null : open,
          closeMinutes: f.open24h ? null : close,
          operatingDays: f.operatingDays,
        },
      };
    }
    case "representative":
      return { local, data: { fullName: f.fullName, designation: f.designation, cnic: f.cnic, isOwner: f.isOwner } };
    case "licence": {
      const issue = displayDateToIso(f.issueDate);
      const expiry = displayDateToIso(f.expiryDate);
      if (issue === null) local.issueDate = "invalidDate";
      if (expiry === null) local.expiryDate = "invalidDate";
      return {
        local,
        data: {
          number: f.licenceNumber,
          issueDate: issue ?? "",
          expiryDate: expiry ?? "",
          ...(form === BLOOD_FORM ? { kind: f.licenceKind } : {}),
        },
      };
    }
    case "doctor":
      return { local, data: doctorPayload(f) };
    case "services":
      return { local, data: servicesPayload(f) };
  }
}

// ---- what a step still needs ------------------------------------------------------------

/** The text key of what is wrong with a field, with the numbers it mentions. */
export type Problem = { key: "needFill" | "needChoose" | "needDocument" | "needWait" | "badLength" | "badReference" | "badPmdc" | "badPhone" | "badCnic" | "badEmail" | "badWebsite" | "badIssueDate" | "licenceExpired" | "badExpiryDate" | "invalidTime" | "missingHoursSame"; values?: { min: number; max: number } };
export type StepProblems = Partial<Record<Field | DocumentKind, Problem>>;

const REFERENCE = /^[A-Za-z0-9][A-Za-z0-9 ./-]*$/;
const PMDC = /^[A-Za-z0-9][A-Za-z0-9 /-]*$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const WEBSITE = /^(https?:\/\/)?[^\s@/.]+(\.[^\s@/.]+)+(:\d+)?([/?#]\S*)?$/i;
const isPhone = (v: string) => /^[+()\-\s\d]{7,20}$/.test(v) && v.replace(/\D/g, "").length >= 7;

/**
 * What keeps a step of the blood bank form from being complete, by field and document, in the
 * order they stand on the page. The same rules as the server's (services/organizations/validation.js
 * and services/bloodBank/registration.js), which checks everything again.
 */
export function stepProblems(step: WizardStep, f: RegistrationForm, more: {
  /** The documents the server has. */
  documents: DocumentKind[];
  uploading?: Partial<Record<DocumentKind, boolean>>;
  /** A government body has no registration to give. */
  registrationRequired: boolean;
  /** Today in Pakistan, YYYY-MM-DD. */
  today: string;
  /** Whether a field may change now; one that can't isn't asked for. */
  open?: (field: Field) => boolean;
}): StepProblems {
  const out: StepProblems = {};
  const add = (field: Field | DocumentKind, problem: Problem | null) => {
    if (problem && !out[field]) out[field] = problem;
  };
  const text = (field: Field, min: number, max: number, rule: { optional?: boolean; pattern?: RegExp; bad?: Problem["key"] } = {}) => {
    const v = String(f[field] ?? "").trim().replace(/\s+/g, " ");
    if (!v) return add(field, rule.optional ? null : { key: "needFill" });
    if (v.length < min || v.length > max) return add(field, { key: "badLength", values: { min, max } });
    if (rule.pattern && !rule.pattern.test(v)) add(field, { key: rule.bad! });
  };
  const phone = (field: "phone" | "secondPhone", optional = false) => {
    const v = f[field].trim();
    if (!v) add(field, optional ? null : { key: "needFill" });
    else if (!isPhone(v)) add(field, { key: "badPhone" });
  };

  if (step === "organization") {
    text("legalName", 2, 150);
    text("tradingName", 2, 150, { optional: true });
    if (!f.legalForm) add("legalForm", { key: "needChoose" });
    if (more.registrationRequired) {
      text("registrationNumber", 2, 60, { pattern: REFERENCE, bad: "badReference" });
      text("registrationAuthority", 2, 120);
    }
  } else if (step === "branch") {
    text("branchName", 2, 120);
    phone("phone");
    if (!f.province) add("province", { key: "needChoose" });
    if (!f.city) add("city", { key: "needChoose" });
    text("fullAddress", 5, 300);
    if (!f.location) add("location", { key: "needChoose" });
  } else if (step === "licence") {
    text("licenceNumber", 3, 40, { pattern: REFERENCE, bad: "badReference" });
    const issue = displayDateToIso(f.issueDate);
    const expiry = displayDateToIso(f.expiryDate);
    if (!issue) add("issueDate", { key: "needChoose" });
    else if (issue > more.today) add("issueDate", { key: "badIssueDate" });
    if (!expiry) add("expiryDate", { key: "needChoose" });
    else if (expiry <= more.today) add("expiryDate", { key: "licenceExpired" });
    else if (issue && expiry <= issue) add("expiryDate", { key: "badExpiryDate" });
  } else if (step === "representative") {
    text("fullName", 3, 100);
    text("designation", 2, 80);
    if (!f.cnic.trim()) add("cnic", { key: "needFill" });
    else if (f.cnic.replace(/\D/g, "").length !== 13) add("cnic", { key: "badCnic" });
    if (f.isOwner === null) add("isOwner", { key: "needChoose" });
  } else if (step === "services") {
    if (!f.components.length) add("components", { key: "needChoose" });
    if (f.hospitalBased) text("parentHospital", 2, 150);
    phone("secondPhone", true);
    text("email", 5, 120, { optional: true, pattern: EMAIL, bad: "badEmail" });
    text("website", 4, 200, { optional: true, pattern: WEBSITE, bad: "badWebsite" });
    if (!f.open24h) {
      const [from, to] = [parseClock(f.opensAt), parseClock(f.closesAt)];
      if (from === null) add("opensAt", { key: f.opensAt.trim() ? "invalidTime" : "needFill" });
      if (to === null) add("closesAt", { key: f.closesAt.trim() ? "invalidTime" : "needFill" });
      else if (from === to) add("closesAt", { key: "missingHoursSame" });
    }
    if (!f.operatingDays.length) add("operatingDays", { key: "needChoose" });
  }
  for (const kind of documentsOnStep(step, BLOOD_FORM, f.isOwner)) {
    if (more.uploading?.[kind]) add(kind, { key: "needWait" });
    else if (!more.documents.includes(kind)) add(kind, { key: "needDocument" });
  }
  if (step === "licence") {
    // The doctor is optional, but the name and the number go together.
    const both = !!(f.doctorName.trim() || f.pmdcNumber.trim());
    text("doctorName", 3, 100, { optional: !both });
    text("pmdcNumber", 2, 30, { optional: !both, pattern: PMDC, bad: "badPmdc" });
  }
  if (more.open) for (const k of Object.keys(out)) if (k in FORM_FIELD_ITEM && !more.open(k as Field)) delete out[k as Field];
  return out;
}

/** Whether something filled in is wrong, which the server would refuse to save even in a draft. */
export const cantBeSaved = (problems: StepProblems): boolean =>
  Object.values(problems).some((p) => !!p && !["needFill", "needChoose", "needDocument", "needWait", "missingHoursSame"].includes(p.key));

/** Whether a step holds something else than before. Compares what would be saved, so a value typed back is no change. */
export function stepChanged(step: WizardStep, before: RegistrationForm, now: RegistrationForm, form?: number | null): boolean {
  const saved = (f: RegistrationForm) => sectionsOfStep(step, form).map((s) => {
    const { data, local } = sectionPayload(s, f, form);
    const tidy = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v]));
    // What can't be read yet (half a time or a date) still counts as typed.
    return [tidy, Object.keys(local).map((k) => f[k as Field])];
  });
  return JSON.stringify(saved(before)) !== JSON.stringify(saved(now));
}

const SERVER_FIELD: Partial<Record<SectionName, Record<string, Field>>> = {
  branch: { name: "branchName", openMinutes: "opensAt", closeMinutes: "closesAt", hours: "opensAt" },
  licence: { number: "licenceNumber", kind: "licenceKind" },
  doctor: { fullName: "doctorName" },
};

/** The server's field errors, under the names of this form's inputs. */
export function errorsForForm(section: SectionName, errors: Record<string, string>): Partial<Record<Field, string>> {
  const out: Partial<Record<Field, string>> = {};
  for (const [k, msg] of Object.entries(errors)) out[(SERVER_FIELD[section]?.[k] ?? k) as Field] = String(msg);
  return out;
}
