import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';
import type { VenuePricingInclusion, VenuePricingInclusionDefaults } from '@duncit/utils';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import {
  MyVenuePricingInclusionDocument,
  SetMyVenuePricingInclusionDocument,
  SetVenuePricingInclusionDocument,
  VenuePricingInclusionDefaultsDocument,
} from '@/graphql/pricing-inclusion';
import { graphqlRequest } from '@/services/graphql.client';

interface LoadState<T> {
  data: T | null;
  loading: boolean;
}

/**
 * One read, asked again on pull-to-refresh and dropped when the screen leaves.
 * A failure leaves `data` null — the card says it could not load — and is logged.
 */
function useLoad<T>(ask: () => Promise<T>, logTag: string) {
  const [state, setState] = useState<LoadState<T>>({ data: null, loading: true });
  const [attempt, setAttempt] = useState(0);
  // `ask` is a fresh closure each render; `attempt` is what asks again.
  const askRef = useRef(ask);
  askRef.current = ask;
  useRefreshRegistration(useCallback(() => setAttempt((value) => value + 1), []));

  useEffect(() => {
    let active = true;
    setState((prev) => ({ ...prev, loading: true }));
    askRef
      .current()
      .then((data) => active && setState({ data, loading: false }))
      .catch((error: unknown) => {
        logs.mobileApp.warn(logTag, 'load', { error });
        if (active) setState({ data: null, loading: false });
      });
    return () => {
      active = false;
    };
  }, [attempt, logTag]);

  return { ...state, setData: (data: T) => setState({ data, loading: false }) };
}

/** Finance's defaults — what a switch left to follow means today. Any signed-in user may read them. */
export function usePricingInclusionDefaults() {
  const { data, loading } = useLoad(
    async () =>
      (await graphqlRequest(VenuePricingInclusionDefaultsDocument, undefined, { auth: true }))
        .venuePricingInclusionDefaults,
    'usePricingInclusionDefaults',
  );
  return { defaults: data, loading: loading && !data };
}

interface MyPricingInclusion {
  own: Partial<VenuePricingInclusion>;
  defaults: VenuePricingInclusionDefaults;
}

/** The signed-in host's own switches with the defaults, and their save — the answer replaces `own` in place. */
export function useMyPricingInclusion() {
  const { data, loading, setData } = useLoad<MyPricingInclusion>(async () => {
    const res = await graphqlRequest(MyVenuePricingInclusionDocument, undefined, { auth: true });
    return { own: res.myVenuePricingInclusion, defaults: res.venuePricingInclusionDefaults };
  }, 'useMyPricingInclusion');

  const save = async (input: VenuePricingInclusion) => {
    const res = await graphqlRequest(SetMyVenuePricingInclusionDocument, { input }, { auth: true });
    if (data) setData({ ...data, own: res.setMyVenuePricingInclusion });
  };

  return {
    own: data?.own ?? null,
    defaults: data?.defaults ?? null,
    loading: loading && !data,
    save,
  };
}

/** A venue's switches, saved by its owner; `onSaved` re-reads the venue so the screen shows what was stored. */
export function useSaveVenuePricingInclusion(venueId: string, onSaved: () => void) {
  return async (input: VenuePricingInclusion) => {
    await graphqlRequest(
      SetVenuePricingInclusionDocument,
      { venue_doc_id: venueId, input },
      { auth: true },
    );
    onSaved();
  };
}
