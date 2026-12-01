import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { TypedDocumentNode } from '@graphql-typed-document-node/core';
import { fireAndForget, logs } from '@duncit/logs';

import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import { RefreshSignal, useOnRefreshSignal } from './refreshSignal';

export interface QueryState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Run a typed query and keep its result, loading flag and worded error. Runs
 * again whenever `variables` change (compared by value), never goes back to an
 * answer older than the one shown, and never sets state after the screen has
 * gone. `skip` holds it until its inputs are ready. A bumped RefreshSignal
 * around it reads it again (the screen came back to the front).
 */
export function useGqlQuery<TResult, TVars extends object>(
  document: TypedDocumentNode<TResult, TVars>,
  variables: TVars,
  options: { skip?: boolean; fallbackError?: string } = {},
): QueryState<TResult> {
  const [data, setData] = useState<TResult | null>(null);
  const [loading, setLoading] = useState(!options.skip);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const sent = useRef(0);
  const answered = useRef(0);
  const key = JSON.stringify(variables);
  const fallback = options.fallbackError ?? '';

  const run = useCallback(async () => {
    const id = ++sent.current;
    /** Whether to show this answer: one sent later may have come back before it. */
    const isNews = () => {
      if (!mounted.current || id < answered.current) return false;
      answered.current = id;
      return true;
    };
    setLoading(true);
    setError(null);
    try {
      const result = await gqlRequest(document, JSON.parse(key) as TVars);
      if (isNews()) setData(result);
    } catch (err) {
      if (isNews()) setError(errorMessage(err, fallback) || 'error');
    } finally {
      if (mounted.current && id === sent.current) setLoading(false);
    }
  }, [document, key, fallback]);

  useEffect(() => {
    mounted.current = true;
    if (!options.skip) fireAndForget(run(), logs.crmApp, 'crm-app/useGqlQuery', 'run');
    return () => {
      mounted.current = false;
    };
  }, [run, options.skip]);

  const refresh = useCallback(() => {
    if (!options.skip) fireAndForget(run(), logs.crmApp, 'crm-app/useGqlQuery', 'refresh');
  }, [run, options.skip]);
  useOnRefreshSignal(useContext(RefreshSignal), refresh);

  return { data, loading, error, refetch: run };
}
