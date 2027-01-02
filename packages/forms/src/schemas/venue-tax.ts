import { z } from 'zod';

import type { Translate } from './translate';

/**
 * A venue's GST declaration as the venue forms hold it: the Partner app, mWeb,
 * the native apps and the Venues console ask the same questions and send the
 * same `VenueTaxProfileInput`. The GSTIN itself is the form's own field; whether
 * the venue has one decides between registered and unregistered.
 */

export const VENUE_TAX_SCHEMES = ['REGISTERED', 'COMPOSITION'] as const;
export const VENUE_TAX_CATEGORIES = ['RESTAURANT', 'HOTEL', 'OTHER'] as const;

export type VenueTaxScheme = (typeof VENUE_TAX_SCHEMES)[number];
export type VenueTaxCategory = (typeof VENUE_TAX_CATEGORIES)[number];

/** The server's own sanity bound on a room rate. */
const ROOM_TARIFF_MAX = 10_000_000;

export interface VenueTaxValues {
  tax_scheme: string;
  /** '' = nothing declared: the venue is billed at Duncit's standard rate. */
  tax_category: string;
  room_tariff: number | string;
  specified_premises_opted_in: boolean;
}

/** `VenueTaxProfile` as the queries read it. */
export interface VenueTaxProfileRecord {
  registration?: string | null;
  category?: string | null;
  room_tariff?: number | null;
  specified_premises_opted_in?: boolean | null;
}

/** The rates a declaration is billed by (`venueRegistrationConfig.tax_rates`). */
export interface VenueTaxRates {
  standard_food_gst_pct: number;
  specified_premises_gst_pct: number;
  tariff_threshold: number;
}

export const blankVenueTaxValues: VenueTaxValues = {
  tax_scheme: 'REGISTERED',
  tax_category: '',
  room_tariff: '',
  specified_premises_opted_in: false,
};

export const venueTaxShape = {
  tax_scheme: z.string(),
  tax_category: z.string(),
  room_tariff: z.union([z.number(), z.string()]),
  specified_premises_opted_in: z.boolean(),
};

const isRoomTariff = (value: number | string) => {
  const text = String(value).trim();
  return text !== '' && Number(text) >= 0 && Number(text) <= ROOM_TARIFF_MAX;
};

/** A hotel that has not opted in states its room rate: it decides the food GST. */
export function makeVenueTaxRefinement(t: Translate) {
  return (values: VenueTaxValues, ctx: z.RefinementCtx) => {
    if (values.tax_category !== 'HOTEL' || values.specified_premises_opted_in) return;
    if (isRoomTariff(values.room_tariff)) return;
    ctx.addIssue({ code: 'custom', path: ['room_tariff'], message: t('shell.venueTax.roomTariffInvalid') });
  };
}

export function toVenueTaxValues(profile: VenueTaxProfileRecord | null | undefined): VenueTaxValues {
  if (!profile) return blankVenueTaxValues;
  return {
    tax_scheme: profile.registration === 'COMPOSITION' ? 'COMPOSITION' : 'REGISTERED',
    tax_category: profile.category ?? '',
    room_tariff: profile.room_tariff ?? '',
    specified_premises_opted_in: profile.specified_premises_opted_in === true,
  };
}

/**
 * The `tax_profile` a save carries, or nothing while no business type is picked —
 * the server then keeps what it has.
 */
export function toVenueTaxInput(values: VenueTaxValues, hasGstin: boolean) {
  const category = VENUE_TAX_CATEGORIES.find((value) => value === values.tax_category);
  if (!category) return {};
  const scheme: VenueTaxScheme = values.tax_scheme === 'COMPOSITION' ? 'COMPOSITION' : 'REGISTERED';
  const hotel = category === 'HOTEL';
  const tariff = hotel && isRoomTariff(values.room_tariff) ? Number(values.room_tariff) : null;
  return {
    tax_profile: {
      registration: hasGstin ? scheme : ('UNREGISTERED' as const),
      category,
      room_tariff: tariff,
      specified_premises_opted_in: hotel && values.specified_premises_opted_in,
    },
  };
}

export interface VenueTaxNote {
  key: string;
  severity: 'info' | 'warning';
  vars?: Record<string, string | number>;
}

const registrationNote = (values: VenueTaxValues, hasGstin: boolean): VenueTaxNote | null => {
  if (!hasGstin) return { key: 'shell.venueTax.unregisteredNote', severity: 'info' };
  if (values.tax_scheme === 'COMPOSITION') return { key: 'shell.venueTax.compositionNote', severity: 'warning' };
  return null;
};

function rateNote(values: VenueTaxValues, rates: VenueTaxRates): VenueTaxNote | null {
  if (!values.tax_category) return { key: 'shell.venueTax.notDeclaredNote', severity: 'info' };
  const aboveThreshold = Number(values.room_tariff) > rates.tariff_threshold;
  const specified = values.tax_category === 'HOTEL' && (values.specified_premises_opted_in || aboveThreshold);
  const pct = specified ? rates.specified_premises_gst_pct : rates.standard_food_gst_pct;
  const key = specified ? 'shell.venueTax.specifiedPremisesNote' : 'shell.venueTax.standardRateNote';
  return { key, severity: specified ? 'warning' : 'info', vars: { pct } };
}

/**
 * What the declaration means for the venue's bills, as translation keys. No rate
 * is stated for a venue that charges no GST, or before the server names one.
 */
export function venueTaxNotes(values: VenueTaxValues, hasGstin: boolean, rates?: VenueTaxRates | null): VenueTaxNote[] {
  const registration = registrationNote(values, hasGstin);
  if (registration) return [registration];
  const rate = rates ? rateNote(values, rates) : null;
  return rate ? [rate] : [];
}
