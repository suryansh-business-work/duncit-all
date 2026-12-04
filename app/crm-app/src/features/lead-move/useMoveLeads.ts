import { useCallback, useMemo, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { trackLeadsConverted } from '@/features/analytics/crmEvents';
import { toMoveLeadsInput, type MoveLeadsSubmit, type MoveLeadType } from '@/forms/move-leads';
import { CrmAppLeadsToMoveDocument, CrmAppMoveLeadsDocument } from '@/graphql/leadMove';
import { PAGE_SIZE, usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';
import type { MoveSort } from './moveColumns';

export type LeadToMove = ResultOf<
  typeof CrmAppLeadsToMoveDocument
>['crmLeadsToMove']['rows'][number];
export type MoveResult = ResultOf<typeof CrmAppMoveLeadsDocument>['moveCrmLeads'];

const NONE: ReadonlySet<string> = new Set();

/** The leads of one type to pick from, searched, ordered and read page by page. */
export function useLeadsToMove(from: MoveLeadType, search: string, sort: MoveSort) {
  const { t } = useTranslation();
  /** The view on screen: what page 1 asks the server for. */
  const view = useMemo(
    () => ({
      entity_type: from,
      query: {
        search: search.trim() || null,
        page: 1,
        page_size: PAGE_SIZE,
        sort_by: sort.field,
        sort_dir: sort.dir,
      },
    }),
    [from, search, sort],
  );
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { crmLeadsToMove } = await gqlRequest(CrmAppLeadsToMoveDocument, {
        ...view,
        query: { ...view.query, page, page_size: pageSize },
      });
      return { rows: crmLeadsToMove.rows, total: crmLeadsToMove.total };
    },
    [view],
  );
  const list = usePagedSearch<LeadToMove>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/MoveLeads',
  });
  return { ...list, view, fetchPage };
}

/**
 * Which leads are ticked, the move waiting for a yes, and how the last one
 * went. `move` says whether the server answered, so the screen can reload.
 */
export function useMoveLeads() {
  const { t } = useTranslation();
  const [ticked, setTicked] = useState(NONE);
  const [pending, setPending] = useState<MoveLeadsSubmit | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MoveResult | null>(null);

  const toggle = useCallback((id: string) => {
    setTicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const tickAll = useCallback((ids: readonly string[]) => setTicked(new Set(ids)), []);
  const clear = useCallback(() => setTicked(NONE), []);
  const ask = useCallback((values: MoveLeadsSubmit) => {
    setResult(null);
    setError(null);
    setPending(values);
  }, []);
  const cancel = useCallback(() => setPending(null), []);
  const closeResult = useCallback(() => setResult(null), []);

  const move = async (values: MoveLeadsSubmit): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const { moveCrmLeads } = await gqlRequest(CrmAppMoveLeadsDocument, {
        input: toMoveLeadsInput(values, [...ticked]),
      });
      setResult(moveCrmLeads);
      trackLeadsConverted(values.from, values.to, moveCrmLeads.moved);
      setPending(null);
      clear();
      if (moveCrmLeads.failed > 0) haptics.error();
      else haptics.success();
      return true;
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return {
    ticked,
    toggle,
    tickAll,
    clear,
    pending,
    ask,
    cancel,
    move,
    busy,
    error,
    result,
    closeResult,
  };
}
