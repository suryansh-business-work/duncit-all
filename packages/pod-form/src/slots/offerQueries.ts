import { gql } from '@apollo/client';
import { VENUE_OFFER_CALENDAR_SDL, VENUE_OFFER_QUOTE_SDL } from '@duncit/utils';

/** Which days and hours the venue is open and free (≤ 62 days a call). */
export const VENUE_OFFER_CALENDAR = gql`${VENUE_OFFER_CALENDAR_SDL}`;

/** The server's price for the host's offer — or why it cannot be sent. */
export const VENUE_OFFER_QUOTE = gql`${VENUE_OFFER_QUOTE_SDL}`;

/** Each opening-offer option's name in this form's own copy — the priced ones, then a free venue. */
export const PODFORM_OFFER_MODEL_KEY: Readonly<Record<string, string>> = {
  PER_GUEST: 'podForm.offer.model.perGuest',
  PER_HOUR: 'podForm.offer.model.perHour',
  FLAT: 'podForm.offer.model.flat',
  FREE: 'podForm.offer.model.free',
};

/**
 * The parts an offered amount already holds (`venueQuoteLines(...).included`,
 * by the venue-offer pricing switches), in this form's own copy — the GST and
 * Duncit's fee (each with its percent), then what the venue receives after them.
 */
export const PODFORM_INCLUDED_KEY: Readonly<Record<string, string>> = {
  'taxes-included': 'podForm.offer.taxesIncluded',
  'duncit-fee-included': 'podForm.offer.duncitFeeIncluded',
  'venue-receives': 'availability.offers.ask.venueReceives',
};

/**
 * The form's own copy key for an "Already in the total" row, else the key the
 * row came with — a row a newer @duncit/utils adds still renders words.
 */
export const podFormIncludedKey = (id: string, fallback: string): string => PODFORM_INCLUDED_KEY[id] ?? fallback;

/** One line on how each option pays the venue (per guest is a minimum order value per person; free pays nothing). */
export const PODFORM_OFFER_HELP_KEY: Readonly<Record<string, string>> = {
  PER_GUEST: 'podForm.offer.help.perGuest',
  PER_HOUR: 'podForm.offer.help.perHour',
  FLAT: 'podForm.offer.help.flat',
  FREE: 'podForm.offer.help.free',
};
