import { crmServiceLabel } from './crm-dashboard';

/**
 * What a CRM lead form (venue, host, ecomm, creator, community) does with its
 * values: how they are cleaned before a save and read back into the form, what
 * the Services Offered picker offers and keeps, and which fields are wrong.
 * Shared by the CRM portal's lead forms and the Duncit CRM app's lead editor,
 * so both store exactly the same data.
 */

export interface CrmLeadContact {
  name: string;
  role: string;
  mobile_number: string;
  whatsapp_number: string;
  email: string;
}

export interface CrmLeadSocialLink {
  name: string;
  url: string;
}

/** A lead's service as the API or a form holds it. */
export interface CrmLeadServiceLike {
  service: string;
  custom_name?: string | null;
  description?: string | null;
}

/** A lead's service as it is sent. */
export interface CrmLeadService {
  service: string;
  custom_name: string;
  description: string;
}

/** Contacts with no name, number or email are dropped, the rest trimmed. */
export const crmCleanContacts = (contacts: readonly CrmLeadContact[]): CrmLeadContact[] =>
  contacts
    .filter((c) => c.name || c.mobile_number || c.email || c.whatsapp_number)
    .map((c) => ({
      name: c.name.trim(),
      role: c.role.trim(),
      mobile_number: c.mobile_number.trim(),
      whatsapp_number: c.whatsapp_number.trim(),
      email: c.email.trim(),
    }));

/** Form rows → API input: trimmed, rows with no service dropped. */
export const crmCleanServices = (services: readonly CrmLeadServiceLike[] | undefined): CrmLeadService[] =>
  (services ?? [])
    .filter((s) => s?.service?.trim())
    .map((s) => ({
      service: s.service.trim(),
      custom_name: (s.custom_name ?? '').trim(),
      description: (s.description ?? '').trim(),
    }));

/** API value → form rows (a lead saved before the field existed has none). */
export const crmServicesToForm = (services: readonly CrmLeadServiceLike[] | null | undefined): CrmLeadService[] =>
  (services ?? []).map((s) => ({
    service: s.service,
    custom_name: s.custom_name ?? '',
    description: s.description ?? '',
  }));

/** Form rows → API input: trimmed, rows without a link dropped. */
export const crmCleanSocialLinks = (rows: readonly CrmLeadSocialLink[] | undefined): CrmLeadSocialLink[] =>
  (rows ?? [])
    .map((row) => ({ name: row.name.trim(), url: row.url.trim() }))
    .filter((row) => row.url !== '');

/** API value → form rows (a lead saved before the field existed has none). */
export const crmSocialLinksToForm = (
  links: readonly { name?: string | null; url?: string | null }[] | null | undefined,
): CrmLeadSocialLink[] => (links ?? []).map((link) => ({ name: link.name ?? '', url: link.url ?? '' }));

/** A list of words or links as it is sent: trimmed, blanks dropped. */
export const crmCleanList = (items: readonly string[]): string[] => items.map((item) => item.trim()).filter(Boolean);

/** Typed tags: trimmed, blanks dropped, each once whatever its case (the first spelling stays). */
export function crmCleanTags(items: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of items) {
    const tag = typeof raw === 'string' ? raw.trim() : '';
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(tag);
  }
  return cleaned;
}

/** A number box's text as it is sent: blank, or text that is not a number, is null. */
export function crmNumberOrNull(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** A stored number as a number box's text. */
export const crmNumberText = (value?: number | null): string =>
  value === null || value === undefined ? '' : String(value);

/** A catalogue service as the picker narrows it by the lead's categories. */
export interface CrmCatalogueService {
  title: string;
  category_id?: string | null;
  sub_category_id?: string | null;
}

/**
 * The titles the Services Offered picker offers: the catalogue narrowed to the
 * lead's categories and sub-categories (a level with nothing picked, or a
 * service filed above that level, is not narrowed), each title once, A–Z.
 */
export function crmServiceTitles(
  rows: readonly CrmCatalogueService[],
  categoryIds: readonly string[],
  subCategoryIds: readonly string[],
): string[] {
  const scoped = rows.filter((row) => {
    const categoryOk = !categoryIds.length || !row.category_id || categoryIds.includes(row.category_id);
    const subOk = !subCategoryIds.length || !row.sub_category_id || subCategoryIds.includes(row.sub_category_id);
    return categoryOk && subOk;
  });
  return Array.from(new Set(scoped.map((row) => row.title))).sort((a, b) => a.localeCompare(b));
}

/**
 * The lead's services after a change in the picker: every picked name, keeping
 * what the lead already held under it (custom name, description). Rows are
 * matched by the name they show, so several legacy "Other" rows stay apart.
 */
export const crmPickServices = <S extends CrmLeadServiceLike>(
  current: readonly S[],
  labels: readonly string[],
): (S | CrmLeadService)[] =>
  crmCleanList(labels).map(
    (label) => current.find((row) => crmServiceLabel(row) === label) ?? { service: label, custom_name: '', description: '' },
  );

/** Read a nested value by its dotted or bracketed path ("contacts[0].email"); undefined when a step is missing. */
export function crmNestedValue(source: unknown, path: string): unknown {
  let current: unknown = source;
  for (const part of path.split(/[.[\]]/).filter(Boolean)) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/** One field that is wrong: its path ("contacts[1].email") and what to fix. */
export interface CrmFieldIssue {
  path: string;
  message: string;
}

const NOT_FIELDS = new Set(['ref', 'type', 'message']);

/**
 * A form's error tree as a flat list, for the summary above a lead form. Takes
 * a react-hook-form tree (leaves are `{ message }` objects) or plain strings.
 */
export function crmFieldIssues(errors: unknown): CrmFieldIssue[] {
  const issues: CrmFieldIssue[] = [];
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'string') {
      issues.push({ path, message: value });
      return;
    }
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((entry, index) => walk(entry, `${path}[${index}]`));
      return;
    }
    const node = value as Record<string, unknown>;
    if (typeof node.message === 'string' && path) {
      issues.push({ path, message: node.message });
      return;
    }
    for (const key of Object.keys(node)) {
      if (!NOT_FIELDS.has(key)) walk(node[key], path ? `${path}.${key}` : key);
    }
  };
  walk(errors, '');
  return issues;
}

/** What a form section needs to know about the form to count its errors. */
export interface CrmFormProgress {
  errors: unknown;
  touchedFields: unknown;
  submitCount: number;
}

/**
 * How many of a section's fields are wrong. A field counts once it was touched
 * or a save was tried, so a form stays quiet while it is being filled in.
 */
export function crmSectionErrorCount(form: CrmFormProgress, paths: readonly string[]): number {
  return paths.reduce((count, path) => {
    const error = crmNestedValue(form.errors, path);
    if (!error) return count;
    if (form.submitCount === 0 && !crmNestedValue(form.touchedFields, path)) return count;
    return count + (Array.isArray(error) ? error.filter(Boolean).length : 1);
  }, 0);
}
