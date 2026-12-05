import { useCallback, useEffect, useRef, useState } from 'react';

import { CrmAppLeadFunnelInsightsDocument } from '@/graphql/leadFunnel';
import type {
  CrmAppLeadFunnelInsightsMutation,
  CrmLeadFunnelInput,
} from '@/generated/graphql/graphql';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

export type FunnelInsight = CrmAppLeadFunnelInsightsMutation['crmLeadFunnelInsights'];

interface InsightState {
  insight: FunnelInsight | null;
  loading: boolean;
  error: string | null;
}

const IDLE: InsightState = { insight: null, loading: false, error: null };

/**
 * The funnel's AI insights, asked for on demand (an AI call costs money): the
 * same filters as the funnel shown. A change of filters clears the answer, and
 * an answer to filters no longer shown is dropped.
 */
export function useFunnelInsights(input: CrmLeadFunnelInput, fallbackError: string) {
  const [state, setState] = useState<InsightState>(IDLE);
  const key = JSON.stringify(input);
  const current = useRef(key);
  const mounted = useRef(true);

  useEffect(() => {
    current.current = key;
    setState(IDLE);
  }, [key]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const ask = useCallback(async () => {
    const asked = key;
    const stillShown = () => mounted.current && current.current === asked;
    setState({ insight: null, loading: true, error: null });
    try {
      const result = await gqlRequest(CrmAppLeadFunnelInsightsDocument, {
        input: JSON.parse(asked) as CrmLeadFunnelInput,
      });
      if (stillShown())
        setState({ insight: result.crmLeadFunnelInsights, loading: false, error: null });
    } catch (error) {
      if (stillShown())
        setState({ insight: null, loading: false, error: errorMessage(error, fallbackError) });
    }
  }, [key, fallbackError]);

  return { ...state, ask };
}
