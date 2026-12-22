import { apiClient } from "./client";
import type {
  ApplicationStatus,
  Day,
  DocumentKind,
  EditableItem,
  MissingItem,
} from "../organizations/wizard";

// Organization registration applications (features F1 and F2, server routes/organizationRouter.js).
// Only the person who started an application can read or change it; documents are
// private and are only opened through short-lived links the server signs.

export type OrganizationType = "bloodbank" | "ambulance" | "hospital";

export type OrganizationConfig = {
  openTypes: OrganizationType[];
  provinces: { name: string; enabled: boolean }[];
  licensingAuthorities: Record<
    string,
    Partial<Record<OrganizationType, { code: string; name: string }>>
  >;
  legalForms: { key: string; label: string; registrationRequired: boolean }[];
  documentKinds: DocumentKind[];
  maxOpenApplications: number;
};

export type ApplicationDocument = {
  id: string;
  kind: DocumentKind;
  mimeType: string;
  bytes: number;
  originalName?: string;
  uploadedAt?: string;
};

export type OrganizationSection = {
  legalName?: string;
  tradingName?: string;
  legalForm?: string;
  registrationNumber?: string;
  registrationAuthority?: string;
};

export type BranchSection = {
  name?: string;
  phone?: string;
  province?: string;
  city?: string;
  fullAddress?: string;
  location?: { latitude: number; longitude: number } | null;
  open24h?: boolean;
  openMinutes?: number | null;
  closeMinutes?: number | null;
  operatingDays?: Day[];
};

export type RepresentativeSection = {
  fullName?: string;
  designation?: string;
  cnic?: string;
  isOwner?: boolean | null;
};

export type LicenceSection = {
  number?: string;
  issueDate?: string;
  expiryDate?: string;
  authority?: { code: string; name: string } | null;
};

// What the applicant is told about the review (feature F2). Reviewer notes and the
// checklist stay with the review team; only outcomes and requests reach the applicant.
export type ApplicantReview = {
  video: {
    status: "scheduled" | "passed" | "failed" | "no_show";
    scheduledAt?: string | null;
    method?: string;
    methodLabel: string;
    link: string;
    instructions: string;
  } | null;
  corrections: { section: string; field: string; reason: string }[];
  correctionMessage: string;
  rejection: { reasons: string[]; note: string } | null;
  decidedAt: string | null;
  organizationStatus: string | null;
  suspension: { reason: string; at?: string | null } | null;
};

export type SectionName = "organization" | "branch" | "representative" | "licence";

export type OrganizationApplication = {
  id: string;
  type: OrganizationType;
  status: ApplicationStatus;
  revision: number;
  organization: OrganizationSection;
  branch: BranchSection;
  representative: RepresentativeSection;
  licence: LicenceSection;
  documents: ApplicationDocument[];
  missing: MissingItem[];
  canEdit: boolean;
  canSubmit: boolean;
  canWithdraw: boolean;
  /** Set while corrections are requested: the only items that can change. */
  editableItems: EditableItem[] | null;
  review?: ApplicantReview;
  createdAt?: string;
  updatedAt?: string;
  submittedAt?: string | null;
  resubmittedAt?: string | null;
  withdrawnAt?: string | null;
};

export type PickedFile = { uri: string; name: string; mimeType: string };

const base = "/organizations";

export const organizationsApi = {
  config: () =>
    apiClient
      .get<{ config: OrganizationConfig }>(`${base}/config`)
      .then((r) => r.data.config),

  list: () =>
    apiClient
      .get<{ applications: OrganizationApplication[] }>(`${base}/applications`)
      .then((r) => r.data.applications ?? []),

  create: (type: OrganizationType) =>
    apiClient
      .post<{ application: OrganizationApplication }>(`${base}/applications`, { type })
      .then((r) => r.data.application),

  get: (id: string) =>
    apiClient
      .get<{ application: OrganizationApplication }>(`${base}/applications/${id}`)
      .then((r) => r.data.application),

  saveSection: (id: string, section: SectionName, data: object, revision?: number) =>
    apiClient
      .put<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/sections/${section}`,
        { data, revision },
      )
      .then((r) => r.data.application),

  uploadDocument: (id: string, kind: DocumentKind, file: PickedFile) => {
    const form = new FormData();
    // React Native's FormData takes a { uri, name, type } file descriptor.
    form.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as any);
    return apiClient
      .put<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/documents/${kind}`,
        form,
        {
          headers: { "Content-Type": "multipart/form-data" },
          transformRequest: (body) => body,
          timeout: 60000,
        },
      )
      .then((r) => r.data.application);
  },

  removeDocument: (id: string, documentId: string) =>
    apiClient
      .delete<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/documents/${documentId}`,
      )
      .then((r) => r.data.application),

  documentLink: (id: string, documentId: string) =>
    apiClient
      .get<{ link: { url: string; expiresInSeconds: number; mimeType: string } }>(
        `${base}/applications/${id}/documents/${documentId}/link`,
      )
      .then((r) => r.data.link),

  submit: (id: string, revision: number) =>
    apiClient
      .post<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/submit`,
        { declarationAccepted: true, revision },
      )
      .then((r) => r.data.application),

  withdraw: (id: string) =>
    apiClient
      .post<{ application: OrganizationApplication }>(`${base}/applications/${id}/withdraw`)
      .then((r) => r.data.application),

  discard: (id: string) => apiClient.delete(`${base}/applications/${id}`),
};
