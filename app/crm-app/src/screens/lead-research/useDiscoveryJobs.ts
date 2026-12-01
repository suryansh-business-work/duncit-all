import { useState } from 'react';
import { crmDiscoveryErrorKey } from '@duncit/utils';

import { jobStarted } from '@/features/background-jobs/jobsStore';
import {
  CrmAppCancelDiscoveryDocument,
  CrmAppDiscoveryJobsDocument,
  CrmAppRetryDiscoveryDocument,
} from '@/graphql/leadResearch';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { usePoll } from '@/hooks/usePoll';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorCode, errorMessage } from '@/utils/errors';
import type { Translate } from '@/i18n/fallback';

/** The discoveries the list shows, newest first — the portal's own limit. */
export const JOBS_LIMIT = 20;
/** While one runs, its progress is read again this often. */
export const JOBS_POLL_MS = 10_000;

const SCOPE = 'crm-app/Discoveries';

/**
 * Why a discovery could not be started, cancelled or retried: the app's words
 * for the refusals the server names by code, the server's own for the rest.
 */
export function discoveryErrorMessage(err: unknown, t: Translate): string {
  const key = crmDiscoveryErrorKey(errorCode(err));
  return key ? t(key) : errorMessage(err, t('crmApp.common.saveFailed'));
}

/**
 * Recent discoveries, read again while any is running, with Cancel (the starter
 * only, the server refuses anyone else) and Retry (a finished one, run again as
 * a new discovery). An action's error is kept against the job it was for.
 */
export function useDiscoveryJobs() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppDiscoveryJobsDocument,
    { limit: JOBS_LIMIT },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const jobs = data?.crmLeadDiscoveryJobs ?? [];
  const running = jobs.some((job) => job.status === 'RUNNING');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ jobId: string; message: string } | null>(null);
  usePoll(refetch, JOBS_POLL_MS, running, SCOPE);

  const guard = async (jobId: string, action: () => Promise<string>) => {
    if (busyId) return;
    setBusyId(jobId);
    setActionError(null);
    try {
      const startedId = await action();
      await Promise.all([jobStarted(startedId), refetch()]);
    } catch (err) {
      setActionError({ jobId, message: discoveryErrorMessage(err, t) });
    } finally {
      setBusyId(null);
    }
  };

  return {
    jobs,
    loaded: data !== null,
    loading,
    error,
    refetch,
    busyId,
    actionError,
    cancel: (jobId: string) =>
      guard(jobId, async () => {
        const answer = await gqlRequest(CrmAppCancelDiscoveryDocument, { id: jobId });
        return answer.cancelCrmLeadDiscovery.id;
      }),
    retry: (jobId: string) =>
      guard(jobId, async () => {
        const answer = await gqlRequest(CrmAppRetryDiscoveryDocument, { id: jobId });
        return answer.retryCrmLeadDiscovery.id;
      }),
  };
}
