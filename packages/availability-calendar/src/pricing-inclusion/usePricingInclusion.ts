import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { VENUE_PRICING_INCLUSION_DEFAULTS_SDL, type VenuePricingInclusionDefaults } from '@duncit/utils';

export const VENUE_PRICING_INCLUSION_DEFAULTS = gql(VENUE_PRICING_INCLUSION_DEFAULTS_SDL);

type DefaultsData = { venuePricingInclusionDefaults: VenuePricingInclusionDefaults };

/** Finance's defaults — what a switch left to follow means today. */
export function usePricingInclusionDefaults() {
  const { data, loading, error } = useQuery<DefaultsData>(VENUE_PRICING_INCLUSION_DEFAULTS, { fetchPolicy: 'cache-first' });
  return { defaults: data?.venuePricingInclusionDefaults ?? null, loading: loading && !data, error };
}
