import type { LeadEmailValues } from './lead-email.types';

/**
 * Emails left unsent, by who was writing to whom. Closing the composer keeps
 * the email here, so opening it again carries on — the portal's minimised
 * window. Held in memory only: it ends with the app, and the key carries the
 * signed-in person, so nobody else on the phone sees it.
 */
const drafts = new Map<string, LeadEmailValues>();

export interface ComposeDraftKey {
  userId: string | undefined;
  kind: string;
  id: string;
  /** Which email on the lead: the contact's address, or the proposal it came from. */
  about: string;
}

export const composeDraftKey = ({ userId, kind, id, about }: ComposeDraftKey): string =>
  [userId ?? '', kind, id, about.trim().toLowerCase()].join('|');

export const readComposeDraft = (key: string): LeadEmailValues | undefined => drafts.get(key);

export const dropComposeDraft = (key: string): void => {
  drafts.delete(key);
};

export const clearComposeDrafts = (): void => drafts.clear();

const WRITTEN = ['to', 'mode', 'subject', 'message', 'rich_html', 'template_id'] as const;

/** Keep what was written; an email left as it opened is not a draft. */
export function keepComposeDraft(
  key: string,
  values: LeadEmailValues,
  opened: LeadEmailValues,
): void {
  const written = WRITTEN.some((field) => values[field] !== opened[field]);
  if (written) drafts.set(key, values);
  else drafts.delete(key);
}
