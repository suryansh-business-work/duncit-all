// Test harness for the venue and host editor suites, not shipped code.
import { gql } from '@apollo/client';
import type { MockedResponse } from '@apollo/client/testing';
import { VENUE_PRICING_INCLUSION_DEFAULTS_SDL, type VenuePricingInclusionDefaults } from '@duncit/utils';

/** Finance's shipped default: both parts inside the offered price. */
export const BOTH_INCLUDED: VenuePricingInclusionDefaults = { gst_inclusive: true, commission_inclusive: true };

/**
 * Finance's venue-offer pricing defaults as `venuePricingInclusionDefaults`
 * answers them — read by the editors (what "Follow…" means) and by the
 * pricing section. Answers every read, as the cache-first query may be asked
 * by the hook and the section alike.
 */
export const pricingDefaultsMock = (
  defaults: VenuePricingInclusionDefaults = BOTH_INCLUDED,
  error?: Error,
): MockedResponse => ({
  request: { query: gql(VENUE_PRICING_INCLUSION_DEFAULTS_SDL) },
  ...(error
    ? { error }
    : { result: { data: { venuePricingInclusionDefaults: { __typename: 'VenuePricingInclusionDefaults', ...defaults } } } }),
  maxUsageCount: Number.POSITIVE_INFINITY,
});
