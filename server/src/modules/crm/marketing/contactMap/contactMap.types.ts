import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';
import { oneOf } from '@utils/one-of';

/** What another record can add to a person: a way to write to them, or the account they have. */
export const FOUND_KINDS = ['EMAIL', 'NUMBER', 'INSTAGRAM', 'ACCOUNT'] as const;
export type FoundKind = (typeof FOUND_KINDS)[number];

/** What the person and the other record have in common. */
export const FOUND_VIA = ['NUMBER', 'EMAIL', 'INSTAGRAM'] as const;
export type FoundVia = (typeof FOUND_VIA)[number];

/** Where the other record is, the most trusted first: an account proved its own address. */
export const FOUND_SOURCES = ['USER', ...CRM_LEAD_ENTITY_TYPES, 'MARKETING_LEAD', 'INSTAGRAM_LEAD', 'INSTAGRAM_CHAT', 'HOST', 'VENUE'] as const;
export type FoundSource = (typeof FOUND_SOURCES)[number];

/** Whether a source is the CRM: whoever may not read its leads does not read what was found on one. */
export const isCrmSource = oneOf<string>(CRM_LEAD_ENTITY_TYPES);

/** One contact a person was missing, and how it was found. */
export interface FoundContact {
  found: FoundKind;
  /** An address, a number (country code and number, digits only), a handle, or an account's id. */
  value: string;
  via: FoundVia;
  source: FoundSource;
  source_id: string;
  source_name: string;
}

export interface ContactKeys {
  numbers: string[];
  emails: string[];
  handles: string[];
}

/** One record somewhere in Duncit, as far as it says how a person is reached. */
export interface ContactRecord extends ContactKeys {
  source: FoundSource;
  id: string;
  name: string;
}

/** A person looked for: what is known of them, and which record they are when they are one. */
export interface ContactSubject extends ContactKeys {
  type: string;
  id: string | null;
}
