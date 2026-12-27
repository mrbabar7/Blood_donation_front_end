// The registration form as data: from an application to the inputs, and from the inputs to
// what the server saves, one section at a time. No React Native imports, so it is tested
// with plain Node (tests/organizationRegistration.test.ts).
import type { OrganizationApplication, SectionName } from "../api/organizations";
import type { TrackStep } from "./bloodRequests";
import {
  BLOOD_FORM,
  FORM_FIELD_ITEM,
  displayDateToIso,
  formatClock,
  isoToDisplayDate,
  parseClock,
  type Day,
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
