import type { TranslateOptions } from './translator';

/**
 * The grievance words mWeb, the native app and the main website share: what
 * happens to a grievance, the published details, and where one stands. They are
 * legal promises, so three hand-kept copies is the drift to avoid.
 *
 * Every key is written out as a literal `t('…')` rather than composed from the
 * step name, because `scripts/verify-translation-keys.mjs` greps source for the
 * literal key — a computed key is reported as shipped-but-never-rendered and
 * fails the Shared Gates job. Same reason `captchaCopy` and `mailCategoryCopy`
 * are shaped this way.
 */

/** The `t` any surface hands in. Structural, so no surface owns this module. */
export type GrievanceTranslate = (key: string, options?: TranslateOptions) => string;

export interface GrievanceEscalationStepCopy {
  /** The shared step key from @duncit/utils — also the React list key. */
  key: 'raise' | 'wait' | 'escalate';
  title: string;
  body: string;
}

export interface GrievanceEscalationCopy {
  title: string;
  /** That no support ticket is needed, said before the person starts typing. */
  warning: string;
  steps: GrievanceEscalationStepCopy[];
}

/** The timeline above every grievance form: raised, confirmed, decided. */
export function grievanceEscalationCopy(t: GrievanceTranslate): GrievanceEscalationCopy {
  return {
    title: t('grievance.escalationTitle'),
    warning: t('grievance.escalationWarning'),
    steps: [
      {
        key: 'raise',
        title: t('grievance.step.raise.title'),
        body: t('grievance.step.raise.body'),
      },
      {
        key: 'wait',
        title: t('grievance.step.wait.title'),
        body: t('grievance.step.wait.body'),
      },
      {
        key: 'escalate',
        title: t('grievance.step.escalate.title'),
        body: t('grievance.step.escalate.body'),
      },
    ],
  };
}

export interface GrievanceTicketFieldCopy {
  label: string;
  /** Under the dropdown on the two apps. */
  selectHint: string;
  /** Under the free-text box on the website, where there is nobody to look up. */
  refHint: string;
  /** The dropdown's closed state, on the two apps. */
  placeholder: string;
  /** The website's box, which is typed into rather than picked from. */
  refPlaceholder: string;
}

/**
 * The support-ticket field's words.
 *
 * mWeb and native render it as a dropdown of the user's own tickets; the
 * website, which has no login, renders it as a box they may type the number
 * into. It is optional everywhere. Same field, same label, two hints — kept together so the two
 * hints cannot start describing different things.
 */
export function grievanceTicketFieldCopy(t: GrievanceTranslate): GrievanceTicketFieldCopy {
  return {
    label: t('grievance.field.support_ticket_ref'),
    selectHint: t('grievance.ticketSelectHint'),
    refHint: t('grievance.ticketRefHint'),
    placeholder: t('grievance.ticketNonePlaceholder'),
    refPlaceholder: t('grievance.ticketRefPlaceholder'),
  };
}

/** One published detail. `field` is its name in the record. */
export interface PublishedDetail {
  field: string;
  label: string;
  value: string;
}

type Details<T extends string> = Partial<Record<T, string | null>> | null | undefined;

const published = <T extends string>(labels: Record<T, string>, record: Details<T>): PublishedDetail[] =>
  (Object.keys(labels) as T[]).map((field) => ({ field, label: labels[field], value: record?.[field]?.trim() ?? '' }));

type OfficerField = 'name' | 'designation' | 'email' | 'phone' | 'address';

/** The Grievance Officer's details in the order they are read. A surface leaves out the blank ones. */
export const grievanceOfficerDetails = (t: GrievanceTranslate, officer: Details<OfficerField>): PublishedDetail[] =>
  published(
    {
      name: t('grievance.officerName'),
      designation: t('grievance.officerDesignation'),
      email: t('grievance.officerEmail'),
      phone: t('grievance.officerPhone'),
      address: t('grievance.officerAddress'),
    },
    officer,
  );

type CompanyField =
  | 'legal_name'
  | 'entity_type'
  | 'registration_no'
  | 'gstin'
  | 'registered_address'
  | 'business_address'
  | 'support_email'
  | 'support_phone';

/** Who runs Duncit, in the order it is read. A surface leaves out the blank ones. */
export const companyDetails = (t: GrievanceTranslate, info: Details<CompanyField>): PublishedDetail[] =>
  published(
    {
      legal_name: t('grievance.company.legalName'),
      entity_type: t('grievance.company.entityType'),
      registration_no: t('grievance.company.registrationNo'),
      gstin: t('grievance.company.gstin'),
      registered_address: t('grievance.company.registeredAddress'),
      business_address: t('grievance.company.businessAddress'),
      support_email: t('grievance.company.supportEmail'),
      support_phone: t('grievance.company.supportPhone'),
    },
    info,
  );

type TrackedStatus = 'RECEIVED' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';

/** Each status in words. */
export const grievanceStatusCopy = (t: GrievanceTranslate): Record<TrackedStatus, string> => ({
  RECEIVED: t('grievance.status.received'),
  IN_REVIEW: t('grievance.status.inReview'),
  RESOLVED: t('grievance.status.resolved'),
  REJECTED: t('grievance.status.rejected'),
});

export interface DarkPatternCertificate {
  title: string;
  body: string;
  signedBy: string;
}

interface AuditedCompany {
  legal_name?: string | null;
  dark_pattern_audit?: { audited_on: string; certified_by: string; current: boolean } | null;
}

/**
 * The certificate of Duncit's yearly dark-pattern self-audit. Null unless the
 * audit is still current and there is a company name to certify: nothing is
 * filled in. `formatDate` takes a local date-time, so the day never shifts.
 */
export const darkPatternCertificate = (
  t: GrievanceTranslate,
  company: AuditedCompany | null | undefined,
  formatDate: (iso: string) => string,
): DarkPatternCertificate | null => {
  const audit = company?.dark_pattern_audit;
  const name = company?.legal_name?.trim();
  if (!audit?.current || !name) return null;
  return {
    title: t('grievance.audit.title'),
    body: t('grievance.audit.body', { vars: { name, date: formatDate(`${audit.audited_on}T00:00:00`) } }),
    signedBy: t('grievance.audit.signedBy', { vars: { person: audit.certified_by } }),
  };
};
