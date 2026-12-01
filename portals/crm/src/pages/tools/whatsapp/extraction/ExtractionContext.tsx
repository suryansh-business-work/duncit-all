import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import type { MutationWaStartExtractionArgs } from '@duncit/gql-types';
import { notifyError } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError, WA_EXTRACTION_POLL_MS } from '@duncit/utils';
import {
  WA_CANCEL_EXTRACTION,
  WA_EXTRACTION,
  WA_START_EXTRACTION,
  type WaExtraction,
} from '../whatsappQueries';
import { getToken } from '../../../../lib/session';

interface ExtractionCtx {
  job: WaExtraction | null;
  starting: boolean;
  open: boolean;
  setOpen: (v: boolean) => void;
  /**
   * Pull contacts and groups; `readMessages` reads each group's recent messages too, which is slower.
   * `accountId` reads one account; null every connected one.
   */
  start: (readMessages?: boolean, accountId?: string | null) => Promise<void>;
  cancel: () => Promise<void>;
  /** What to do when a job finishes, e.g. read the tables again; undefined when the page leaves. */
  setOnDone: (cb: (() => void) | undefined) => void;
}

const Ctx = createContext<ExtractionCtx | null>(null);

/** App-wide WhatsApp extraction state: starts a background job and polls its
 * progress so the floating widget persists across navigation. */
export function ExtractionProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const { t } = useTranslation();
  const authed = !!getToken();
  const [open, setOpen] = useState(false);
  const [onDone, setOnDone] = useState<(() => void) | undefined>(undefined);
  const { data, startPolling, stopPolling, refetch } = useQuery<{ waExtraction: WaExtraction | null }>(WA_EXTRACTION, {
    skip: !authed,
    fetchPolicy: 'network-only',
  });
  // Until the job itself is read back, so the buttons never come alive in between.
  const [starting, setStarting] = useState(false);
  const [startMut] = useMutation<{ waStartExtraction: WaExtraction }, MutationWaStartExtractionArgs>(WA_START_EXTRACTION);
  const [cancelMut] = useMutation<{ waCancelExtraction: WaExtraction | null }>(WA_CANCEL_EXTRACTION);
  const job: WaExtraction | null = data?.waExtraction ?? null;
  const running = job?.status === 'RUNNING';

  // A function given to a state setter is an updater, so it is wrapped to be stored as it is.
  const keepOnDone = useCallback((cb: (() => void) | undefined) => setOnDone(() => cb), []);

  useEffect(() => {
    if (running) startPolling(WA_EXTRACTION_POLL_MS);
    else stopPolling();
  }, [running, startPolling, stopPolling]);

  // Fire the completion callback (e.g. refetch the contacts table) once per finish.
  const [lastDone, setLastDone] = useState<string | null>(null);
  useEffect(() => {
    if (job?.status === 'DONE' && job.id !== lastDone) {
      setLastDone(job.id);
      onDone?.();
    }
  }, [job, lastDone, onDone]);

  const start = useCallback(
    async (readMessages = false, accountId: string | null = null) => {
      setOpen(true);
      setStarting(true);
      try {
        await startMut({ variables: { input: { read_messages: readMessages, ...(accountId ? { account_id: accountId } : {}) } } });
      } catch (error) {
        logs.portal.crm.error('ExtractionProvider', 'start', { error });
        notifyError(parseApiError(error, t('crmWaGen.extract.startFailed')));
      }
      try {
        await refetch();
      } finally {
        setStarting(false);
      }
    },
    [startMut, refetch, t],
  );

  const cancel = useCallback(async () => {
    try {
      await cancelMut();
    } catch (error) {
      logs.portal.crm.error('ExtractionProvider', 'cancel', { error });
      notifyError(parseApiError(error));
    }
    await refetch();
  }, [cancelMut, refetch]);

  const value = useMemo<ExtractionCtx>(
    () => ({ job, starting, open, setOpen, start, cancel, setOnDone: keepOnDone }),
    [job, starting, open, start, cancel, keepOnDone],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useExtraction(): ExtractionCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useExtraction must be used within an ExtractionProvider');
  return ctx;
}
