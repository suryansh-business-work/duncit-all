import { useApolloClient, useMutation } from '@apollo/client/react';
import type { NotetakerExportFormat } from '@duncit/gql-types';
import { downloadTextFile } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { exportFileOf } from '../meeting';
import {
  CANCEL_NOTETAKER_MEETING,
  DELETE_NOTETAKER_MEETING,
  JOIN_NOTETAKER_NOW,
  NOTETAKER_EXPORT,
  REGENERATE_NOTETAKER_NOTES,
  RETRY_NOTETAKER_MEETING,
  REVIEW_NOTETAKER_NOTES,
  STOP_NOTETAKER_MEETING,
} from '../operations';
import { useRun } from '../run';

/**
 * Every button of a meeting, each one server call with its toast. The
 * meeting-level mutations answer with the meeting, so the page repaints from
 * the cache without a refetch.
 */
export function useDetailActions(id: string, onDeleted: () => void) {
  const { t } = useTranslation();
  const run = useRun();
  const client = useApolloClient();
  const variables = { variables: { id } };
  const [join, joining] = useMutation(JOIN_NOTETAKER_NOW);
  const [stop, stopping] = useMutation(STOP_NOTETAKER_MEETING);
  const [cancel, cancelling] = useMutation(CANCEL_NOTETAKER_MEETING);
  const [retry, retrying] = useMutation(RETRY_NOTETAKER_MEETING);
  const [regenerate, regenerating] = useMutation(REGENERATE_NOTETAKER_NOTES);
  const [review, reviewing] = useMutation(REVIEW_NOTETAKER_NOTES);
  const [remove, removing] = useMutation(DELETE_NOTETAKER_MEETING);

  const busy = [joining, stopping, cancelling, retrying, regenerating, reviewing, removing].some((state) => state.loading);

  return {
    busy,
    joinNow: () => run(() => join(variables), t('notetaker.toast.joining')),
    stop: () => run(() => stop(variables), t('notetaker.toast.stopped')),
    cancel: () => run(() => cancel(variables), t('notetaker.toast.cancelled')),
    retry: () => run(() => retry(variables), t('notetaker.toast.retried')),
    regenerate: () => run(() => regenerate(variables), t('notetaker.toast.regenerating')),
    review: (saveToCrm: boolean) =>
      run(() => review({ variables: { id, save_to_crm: saveToCrm } }), t(saveToCrm ? 'notetaker.toast.savedToCrm' : 'notetaker.toast.reviewed')),
    remove: async () => {
      const done = await run(() => remove(variables), t('notetaker.toast.deleted'));
      if (done) onDeleted();
    },
    exportAs: async (format: NotetakerExportFormat) => {
      const result = await run(() => client.query<{ notetakerExport: string }>({ query: NOTETAKER_EXPORT, variables: { id, format }, fetchPolicy: 'no-cache' }));
      const contents = result?.data?.notetakerExport;
      if (contents == null) return;
      const { filename, mime } = exportFileOf(id, format);
      run(async () => downloadTextFile(contents, filename, mime), t('notetaker.toast.exported', { vars: { file: filename } }));
    },
  };
}

export type DetailActionsApi = ReturnType<typeof useDetailActions>;
