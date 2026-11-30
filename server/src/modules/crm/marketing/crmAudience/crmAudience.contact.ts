import { FILLED, anyOf, not, type Filter } from './crmAudience.types';

/**
 * What a lead can be reached on, read off every place a lead stores it: the
 * contacts, the profile links and the social links an operator named by hand.
 * Every lead kind is asked the same paths — one a kind does not have is simply
 * never there.
 */

const contactWith = (field: string): Filter => ({ contacts: { $elemMatch: { [field]: FILLED } } });

/** A named social link, or any stored profile address, on this network. */
const onNetwork = (pattern: RegExp): Filter[] => [
  { social_links: { $elemMatch: { url: FILLED, $or: [{ url: pattern }, { name: pattern }] } } },
  { profile_links: pattern },
  { marketplace_links: pattern },
  { community_link: pattern },
  { website: pattern },
];

const INSTAGRAM = /instagram/i;
const FACEBOOK = /facebook|fb\.com/i;
const YOUTUBE = /youtube|youtu\.be/i;
const LINKEDIN = /linkedin/i;

/** Each "has it" question, as the filter that is true when the lead has it. */
export const PRESENCE: Readonly<Record<string, Filter>> = {
  has_email: contactWith('email'),
  has_mobile: contactWith('mobile_number'),
  has_whatsapp: contactWith('whatsapp_number'),
  has_instagram: anyOf([
    { instagram_link: FILLED },
    { $and: [{ primary_platform: INSTAGRAM }, { handle: FILLED }] },
    ...onNetwork(INSTAGRAM),
  ]),
  has_facebook: anyOf(onNetwork(FACEBOOK)),
  has_youtube: anyOf([{ $and: [{ primary_platform: YOUTUBE }, { handle: FILLED }] }, ...onNetwork(YOUTUBE)]),
  has_linkedin: anyOf(onNetwork(LINKEDIN)),
  has_website: { website: FILLED },
};

/** Has it, or has not. */
export const presence = (key: string, has: boolean): Filter => (has ? PRESENCE[key] : not(PRESENCE[key]));

interface StoredContact {
  name?: string | null;
  mobile_number?: string | null;
  whatsapp_number?: string | null;
  email?: string | null;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The first address among a lead's contacts that is usable, with whose it is. One lead is written to once. */
export function leadEmail(
  contacts: readonly StoredContact[] | null | undefined,
  usable: (email: string) => boolean = () => true
): { email: string; name: string } | null {
  for (const contact of contacts ?? []) {
    const email = text(contact?.email).toLowerCase();
    if (email && usable(email)) return { email, name: text(contact?.name) };
  }
  return null;
}

/** The first WhatsApp number among a lead's contacts, or else the first mobile. */
export function leadNumber(contacts: readonly StoredContact[] | null | undefined): { number: string; name: string } | null {
  const pick = (field: 'whatsapp_number' | 'mobile_number') => {
    const found = (contacts ?? []).find((contact) => text(contact?.[field]));
    return found ? { number: text(found[field]), name: text(found.name) } : null;
  };
  return pick('whatsapp_number') ?? pick('mobile_number');
}

/** r***@example.com — enough to recognise, not enough to write to. */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at < 1) return email ? '***' : '';
  return `${email[0]}***${email.slice(at)}`;
}

/** ******3210 — the last four digits. */
export function maskPhone(number: string): string {
  const digits = number.replaceAll(/\D/g, '');
  return digits ? `******${digits.slice(-4)}` : '';
}
