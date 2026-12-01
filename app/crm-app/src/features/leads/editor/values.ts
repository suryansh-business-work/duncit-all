import { emptyCrmContact, type CrmContactValues } from '@duncit/forms/schemas';
import {
  crmCleanContacts,
  crmCleanList,
  crmCleanServices,
  crmCleanSocialLinks,
  crmCleanTags,
  crmNumberOrNull,
  crmNumberText,
  crmServicesToForm,
  crmSocialLinksToForm,
  type CrmLeadService,
  type CrmLeadSocialLink,
} from '@duncit/utils';

import type { LeadKind } from '@/features/leads/leadKinds';
import {
  fieldInUse,
  fieldValues,
  type EditorField,
  type ValueSpec,
  type ValueType,
} from './fields';
import { KIND_EDITORS } from './kinds';

/**
 * Form values ⇄ API, for every lead kind, driven by KIND_EDITORS. Pure: the
 * editor screen, the save and their tests all go through these functions. The
 * cleaning itself is shared with the portal (@duncit/utils crm-lead-form), so
 * the phone and the web store the same data.
 */

export type LeadFormValues = Record<string, unknown> & {
  contacts: CrmContactValues[];
  services_offered: CrmLeadService[];
  social_links: CrmLeadSocialLink[];
  next_follow_up_date: string | null;
};

/** A host lead linked to a venue, as the picker names it. */
export interface LinkedHost {
  id: string;
  host_name: string;
}

const kindFields = (kind: LeadKind): EditorField[] =>
  KIND_EDITORS[kind].sections.flatMap((section) => section.fields);

/** Every value the kind's editor holds, in its order. */
export const kindValues = (kind: LeadKind): ValueSpec[] => kindFields(kind).flatMap(fieldValues);

/** A stored text or number as form text; anything else (null, an object) as empty. */
function str(value: unknown): string {
  if (typeof value === 'string') return value;
  return typeof value === 'number' ? crmNumberText(value) : '';
}

const rows = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const words = (value: unknown): string[] =>
  rows(value).filter((item): item is string => typeof item === 'string');

/** The value a new lead starts with. */
const EMPTY: Record<ValueType, () => unknown> = {
  text: () => '',
  option: () => '',
  id: () => '',
  number: () => '',
  flag: () => false,
  date: () => null,
  list: () => [],
  ids: () => [],
  tags: () => [],
  links: () => [],
  contacts: () => [{ ...emptyCrmContact }],
  services: () => [],
  socialLinks: () => [],
  json: () => '{}',
  shown: () => [],
};

const toContactRows = (value: unknown): CrmContactValues[] => {
  const contacts = rows(value) as Partial<CrmContactValues>[];
  if (contacts.length === 0) return [{ ...emptyCrmContact }];
  return contacts.map((c) => ({
    name: str(c.name),
    role: str(c.role),
    mobile_number: str(c.mobile_number),
    whatsapp_number: str(c.whatsapp_number),
    email: str(c.email),
  }));
};

/** What a saved value becomes in the form: the shape the schema checks, never null. */
const FROM_API: Record<ValueType, (value: unknown) => unknown> = {
  text: str,
  option: str,
  id: str,
  number: str,
  flag: (value) => value === true,
  date: (value) => str(value) || null,
  list: words,
  ids: words,
  tags: words,
  links: words,
  contacts: toContactRows,
  services: (value) => crmServicesToForm(rows(value) as CrmLeadService[]),
  socialLinks: (value) => crmSocialLinksToForm(rows(value) as CrmLeadSocialLink[]),
  json: (value) => str(value) || '{}',
  shown: rows,
};

/** What a form value becomes in the mutation's input. */
const TO_API: Record<Exclude<ValueType, 'shown'>, (value: unknown) => unknown> = {
  text: (value) => str(value).trim(),
  option: str,
  id: (value) => str(value).trim() || null,
  number: (value) => crmNumberOrNull(str(value)),
  flag: (value) => value === true,
  date: (value) => str(value) || null,
  list: words,
  ids: (value) => words(value).filter(Boolean),
  tags: (value) => crmCleanTags(rows(value)),
  links: (value) => crmCleanList(words(value)),
  contacts: (value) => crmCleanContacts(rows(value) as CrmContactValues[]),
  services: (value) => crmCleanServices(rows(value) as CrmLeadService[]),
  socialLinks: (value) => crmCleanSocialLinks(rows(value) as CrmLeadSocialLink[]),
  json: (value) => str(value) || '{}',
};

/** A new lead of this kind: the portal's own starting values (status New, priority Medium, one blank contact). */
export function leadDefaults(kind: LeadKind): LeadFormValues {
  return {
    ...Object.fromEntries(kindValues(kind).map(({ name, type }) => [name, EMPTY[type]()])),
    contacts: [{ ...emptyCrmContact }],
    services_offered: [],
    social_links: [],
    next_follow_up_date: null,
    lead_status: 'New',
    priority: 'Medium',
  };
}

/** A saved lead → the form. A field the read did not bring keeps its starting value. */
export function leadToForm(kind: LeadKind, lead: Record<string, unknown>): LeadFormValues {
  const values = leadDefaults(kind);
  for (const { name, type } of kindValues(kind)) {
    if (lead[name] !== undefined) values[name] = FROM_API[type](lead[name]);
  }
  return values;
}

/**
 * The form → the kind's create/update input: every field of the portal's form,
 * cleaned as the portal cleans it. A field that is not in use (the other venue
 * type while Other is not picked) is sent blank.
 */
export function formToInput(kind: LeadKind, values: LeadFormValues): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const field of kindFields(kind)) {
    const inUse = fieldInUse(field, values);
    for (const { name, type } of fieldValues(field)) {
      if (type === 'shown') continue;
      input[name] = TO_API[type](inUse ? values[name] : EMPTY[type]());
    }
  }
  return input;
}
