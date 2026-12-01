import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { useConfirm, notifySuccess, notifyError } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import type { LogRejectionValues } from './log-rejection';
import type { AppBuildApp } from '../queries';
import {
  LOG_STORE_REJECTION,
  RESOLVE_STORE_ISSUE,
  SET_STORE_ISSUE_REVIEWER_MESSAGE,
  type ReleaseStore,
  type StoreReleaseIssue,
} from './queries';

export interface ReleaseActions {
  submitLatest: () => void;
  resolve: (issue: StoreReleaseIssue) => Promise<void>;
  saveReviewerMessage: (issue: StoreReleaseIssue, message: string) => Promise<void>;
  logRejection: (values: LogRejectionValues) => Promise<boolean>;
  busy: { resolving: boolean; savingMessage: boolean; logging: boolean };
}

interface ReleaseScope {
  app: AppBuildApp;
  store: ReleaseStore;
  /** Opens the release check for the application's newest build on this store. */
  submitLatest: () => void;
  refetch: () => Promise<unknown>;
}

/**
 * Everything the Releases page can do to a store, each confirmed where it
 * cannot be taken back and each followed by a fresh read of the store.
 */
export function useReleaseActions({ app, store, submitLatest, refetch }: ReleaseScope): ReleaseActions {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [resolveMutation, resolving] = useMutation<any>(RESOLVE_STORE_ISSUE);
  const [messageMutation, savingMessage] = useMutation<any>(SET_STORE_ISSUE_REVIEWER_MESSAGE);
  const [logMutation, logging] = useMutation<any>(LOG_STORE_REJECTION);

  const resolve = useCallback(
    async (issue: StoreReleaseIssue) => {
      const ok = await confirm({
        title: t('tech.appBuilds.resolveIssueTitle'),
        message: t('tech.appBuilds.resolveIssueMessage', { vars: { version: issue.version } }),
        confirmLabel: t('tech.appBuilds.resolveIssueAction'),
      });
      if (!ok) return;
      try {
        await resolveMutation({ variables: { id: issue.id } });
        notifySuccess(t('tech.appBuilds.resolveIssueDone'));
        await refetch();
      } catch (err) {
        notifyError(parseApiError(err));
      }
    },
    [confirm, refetch, resolveMutation, t]
  );

  const saveReviewerMessage = useCallback(
    async (issue: StoreReleaseIssue, message: string) => {
      try {
        await messageMutation({ variables: { id: issue.id, message } });
        notifySuccess(t('tech.appBuilds.reviewerMessageSaved'));
        await refetch();
      } catch (err) {
        notifyError(parseApiError(err));
      }
    },
    [messageMutation, refetch, t]
  );

  const logRejection = useCallback(
    async (values: LogRejectionValues) => {
      try {
        await logMutation({ variables: { input: { app, store, ...values } } });
        notifySuccess(t('tech.appBuilds.logRejectionDone'));
        await refetch();
        return true;
      } catch (err) {
        notifyError(parseApiError(err));
        return false;
      }
    },
    [app, logMutation, refetch, store, t]
  );

  return {
    submitLatest,
    resolve,
    saveReviewerMessage,
    logRejection,
    busy: {
      resolving: resolving.loading,
      savingMessage: savingMessage.loading,
      logging: logging.loading,
    },
  };
}
