import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  MY_VENUE_PRICING_INCLUSION_SDL,
  SET_MY_VENUE_PRICING_INCLUSION_SDL,
  SET_VENUE_PRICING_INCLUSION_SDL,
  VENUE_PRICING_INCLUSION_DEFAULTS_SDL,
  type VenuePricingInclusion,
  type VenuePricingInclusionDefaults,
} from '@duncit/utils';

export const VENUE_PRICING_INCLUSION_DEFAULTS = gql(VENUE_PRICING_INCLUSION_DEFAULTS_SDL);
export const MY_VENUE_PRICING_INCLUSION = gql(MY_VENUE_PRICING_INCLUSION_SDL);
export const SET_MY_VENUE_PRICING_INCLUSION = gql(SET_MY_VENUE_PRICING_INCLUSION_SDL);
export const SET_VENUE_PRICING_INCLUSION = gql(SET_VENUE_PRICING_INCLUSION_SDL);

type DefaultsData = { venuePricingInclusionDefaults: VenuePricingInclusionDefaults };
type MyData = DefaultsData & { myVenuePricingInclusion: VenuePricingInclusion };

/** Finance's defaults — what a switch left to follow means today. */
export function usePricingInclusionDefaults() {
  const { data, loading, error } = useQuery<DefaultsData>(VENUE_PRICING_INCLUSION_DEFAULTS, { fetchPolicy: 'cache-first' });
  return { defaults: data?.venuePricingInclusionDefaults ?? null, loading: loading && !data, error };
}

/** The signed-in host's own switches, with the defaults, and their save (answered in place). */
export function useMyPricingInclusion() {
  const { data, loading, error } = useQuery<MyData>(MY_VENUE_PRICING_INCLUSION, { fetchPolicy: 'cache-and-network' });
  const [mutate, state] = useMutation<{ setMyVenuePricingInclusion: VenuePricingInclusion }>(SET_MY_VENUE_PRICING_INCLUSION);
  const save = async (input: VenuePricingInclusion) => {
    await mutate({
      variables: { input },
      update(cache, result) {
        const saved = result.data?.setMyVenuePricingInclusion;
        if (saved && data) cache.writeQuery({ query: MY_VENUE_PRICING_INCLUSION, data: { ...data, myVenuePricingInclusion: saved } });
      },
    });
  };
  return {
    own: data?.myVenuePricingInclusion ?? null,
    defaults: data?.venuePricingInclusionDefaults ?? null,
    loading: loading && !data,
    error,
    save,
    saving: state.loading,
  };
}

/** A venue's switches save — its owner, or staff. The answer is the Venue, so every read of it updates in place. */
export function useSaveVenuePricingInclusion(venueId: string) {
  const [mutate, state] = useMutation(SET_VENUE_PRICING_INCLUSION);
  const save = async (input: VenuePricingInclusion) => {
    await mutate({ variables: { venue_doc_id: venueId, input } });
  };
  return { save, saving: state.loading };
}
