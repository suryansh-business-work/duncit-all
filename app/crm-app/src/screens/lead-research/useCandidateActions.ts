import { useCallback, useState } from 'react';

import {
  CrmAppApproveCandidatesDocument,
  CrmAppRejectCandidatesDocument,
} from '@/graphql/leadResearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import type { ApprovalOutcome } from './research.types';

export type DecisionKind = 'approve' | 'reject';

/** The candidates a confirmation dialog is open for. */
export interface PendingDecision {
  kind: DecisionKind;
  ids: readonly string[];
}

/** The last approval's outcomes, with each candidate's lead type so an added lead can be opened. */
export interface ApprovalResults {
  outcomes: readonly ApprovalOutcome[];
  leadTypes: Readonly<Record<string, string>>;
}

const NO_RESULTS: ApprovalResults = { outcomes: [], leadTypes: {} };

/**
 * Add to CRM and Reject for one candidate or a ticked set, as the portal's
 * useCandidateActions: which dialog is open, its error (the dialog stays open
 * on one), every approval outcome, and how many were rejected. `onSettled`
 * runs after either decision lands, to read the list or the candidate again.
 */
export function useCandidateActions(onSettled: () => void) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<PendingDecision | null>(null);
  const [leadTypes, setLeadTypes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ApprovalResults>(NO_RESULTS);
  const [rejected, setRejected] = useState<number | null>(null);

  const request = useCallback(
    (kind: DecisionKind, candidates: readonly { id: string; lead_type: string }[]) => {
      if (candidates.length === 0) return;
      setError(null);
      setLeadTypes(Object.fromEntries(candidates.map((c) => [c.id, c.lead_type])));
      setPending({ kind, ids: candidates.map((c) => c.id) });
    },
    [],
  );

  const close = () => {
    setPending(null);
    setError(null);
  };

  const run = async (decide: (ids: string[]) => Promise<void>) => {
    if (!pending || busy) return;
    setBusy(true);
    setError(null);
    try {
      await decide([...pending.ids]);
      setPending(null);
      onSettled();
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const approve = (allowUnqualified: boolean) =>
    run(async (ids) => {
      const { approveCrmLeadCandidates } = await gqlRequest(CrmAppApproveCandidatesDocument, {
        ids,
        allow_unqualified: allowUnqualified,
      });
      setResults({ outcomes: approveCrmLeadCandidates, leadTypes });
      setRejected(null);
    });

  const reject = (note: string) =>
    run(async (ids) => {
      const { rejectCrmLeadCandidates } = await gqlRequest(CrmAppRejectCandidatesDocument, {
        ids,
        note: note.trim() || null,
      });
      setRejected(rejectCrmLeadCandidates);
    });

  const clearResults = () => setResults(NO_RESULTS);

  return {
    pending,
    error,
    busy,
    results,
    /** How many the last Reject rejected, until the next decision. */
    rejected,
    request,
    close,
    approve,
    reject,
    clearResults,
  };
}

export type CandidateActions = ReturnType<typeof useCandidateActions>;
