import type { Translator } from '@duncit/app-settings';
import { leadTypeLabel } from '../crm-audience-page/labels';
import type { FoundContact, FoundKind, FoundSource, FoundVia } from './types';

type T = Translator['t'];

// Every key is written out: the translation gate greps for the literal.

export const foundKindLabel = (t: T, kind: FoundKind): string =>
  ({
    EMAIL: t('marketing.foundContacts.kind.email'),
    NUMBER: t('marketing.foundContacts.kind.number'),
    INSTAGRAM: t('marketing.foundContacts.kind.instagram'),
    ACCOUNT: t('marketing.foundContacts.kind.account'),
  })[kind];

/** "12 emails found". */
export function foundCountLabel(t: T, kind: FoundKind, count: number): string {
  switch (kind) {
    case 'EMAIL':
      return t('marketing.foundContacts.count.email', { count });
    case 'NUMBER':
      return t('marketing.foundContacts.count.number', { count });
    case 'INSTAGRAM':
      return t('marketing.foundContacts.count.instagram', { count });
    default:
      return t('marketing.foundContacts.count.account', { count });
  }
}

export const foundViaLabel = (t: T, via: FoundVia): string =>
  ({
    NUMBER: t('marketing.foundContacts.via.number'),
    EMAIL: t('marketing.foundContacts.via.email'),
    INSTAGRAM: t('marketing.foundContacts.via.instagram'),
  })[via];

/** Where it was found. A CRM lead is named as the audience pages name its kind. */
export function foundSourceLabel(t: T, source: FoundSource): string {
  switch (source) {
    case 'USER':
      return t('marketing.foundContacts.source.user');
    case 'MARKETING_LEAD':
      return t('marketing.foundContacts.source.marketingLead');
    case 'INSTAGRAM_LEAD':
      return t('marketing.foundContacts.source.instagramLead');
    case 'INSTAGRAM_CHAT':
      return t('marketing.foundContacts.source.instagramChat');
    case 'HOST':
      return t('marketing.foundContacts.source.host');
    case 'VENUE':
      return t('marketing.foundContacts.source.venue');
    default:
      return leadTypeLabel(t, source);
  }
}

/** The contact itself. An account's id says nothing to a reader, so it is named for what it is. */
export function foundValue(t: T, { found, value }: Pick<FoundContact, 'found' | 'value'>): string {
  if (found === 'ACCOUNT') return t('marketing.foundContacts.hasAccount');
  return found === 'INSTAGRAM' ? `@${value}` : value;
}

/** "Same number in User Management". */
export const foundHow = (t: T, { via, source }: Pick<FoundContact, 'via' | 'source'>): string =>
  t('marketing.foundContacts.how', { vars: { via: foundViaLabel(t, via), source: foundSourceLabel(t, source) } });
