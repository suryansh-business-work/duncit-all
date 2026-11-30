import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { fireAndForget, logs } from '@duncit/logs';

import { toMoveLeadsInput, type MoveLeadsSubmit, type MoveLeadType } from '@/forms/move-leads';
import { CrmAppLeadsToMoveDocument, CrmAppMoveLeadsDocument } from '@/graphql/leadMove';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';

export type LeadToMove = ResultOf<
  typeof CrmAppLeadsToMoveDocument
>['crmLeadsToMove']['rows'][number];
export type MoveResult = ResultOf<typeof CrmAppMoveLeadsDocument>['moveCrmLeads'];

const NONE: ReadonlySet<string> = new Set();

/** The leads of one type to pick from, searched and read page by page, newest first. */
export function useLeadsToMove(from: MoveLeadType, search: string) {
  const { t } = useTranslation();
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { crmLeadsToMove } = await gqlRequest(CrmAppLeadsToMoveDocument, {
        entity_type: from,
        query: {
          search: search.trim() || null,
          page,
          page_size: pageSize,
          sort_by: 'created_at',
          sort_dir: 'desc',
        },
      });
      return { rows: crmLeadsToMove.rows, total: crmLeadsToMove.total };
    },
    [from, search],
  );
  return usePagedSearch<LeadToMove>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/MoveLeads',
  });
}

/**
 * Which leads are ticked, the move waiting for a yes, and how the last one
 * went. `onMoved` runs once the server has answered, so the list can reload.
 */
export function useMoveLeads(onMoved: () => void) {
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
  const clear = useCallback(() => setTicked(NONE), []);
  const ask = useCallback((values: MoveLeadsSubmit) => {
    setResult(null);
    setError(null);
    setPending(values);
  }, []);
  const cancel = useCallback(() => setPending(null), []);
  const closeResult = useCallback(() => setResult(null), []);

  const move = async (values: MoveLeadsSubmit) => {
    setBusy(true);
    setError(null);
    try {
      const { moveCrmLeads } = await gqlRequest(CrmAppMoveLeadsDocument, {
        input: toMoveLeadsInput(values, [...ticked]),
      });
      setResult(moveCrmLeads);
      setPending(null);
      clear();
      if (moveCrmLeads.failed > 0) haptics.error();
      else haptics.success();
      onMoved();
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    } finally {
      setBusy(false);
    }
  };
  const confirm = () => {
    if (pending) fireAndForget(move(pending), logs.crmApp, 'crm-app/MoveLeads', 'move');
  };

  return { ticked, toggle, clear, pending, ask, cancel, confirm, busy, error, result, closeResult };
}
