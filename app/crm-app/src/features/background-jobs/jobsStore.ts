import { create } from 'zustand';
import {
  backgroundJobNotice,
  settledJobs,
  type BackgroundJob,
  type BackgroundJobNotice,
  type BackgroundJobStatus,
} from '@duncit/utils';
import { logs } from '@duncit/logs';

import {
  CrmAppBackgroundJobsDocument,
  CrmAppBulkDeletableTablesDocument,
  CrmAppCancelBackgroundJobDocument,
  CrmAppClearBackgroundJobsDocument,
  CrmAppDismissBackgroundJobDocument,
  CrmAppStartBulkDeleteDocument,
} from '@/graphql/backgroundJobs';
import { gqlRequest } from '@/services/graphql.client';

/** What a list hands over when someone asks it to delete rows. */
export interface BulkDeleteRequest {
  /** The `<name>Table` query behind the list. */
  table: string;
  /** SELECTED deletes the ticked rows; ALL every row matching the view. */
  mode: 'SELECTED' | 'ALL';
  /** That query's variables for the view on screen. */
  variables: Record<string, unknown>;
  /** SELECTED only: the ticked row ids. */
  ids: readonly string[];
  /** What the person was looking at, for the Background tasks screen. */
  label: string;
}

interface JobsState {
  jobs: readonly BackgroundJob[];
  /** The tables this person may bulk delete from. */
  deletable: ReadonlySet<string>;
  /** How the last job ended, until it is read. */
  notice: BackgroundJobNotice | null;
  load: () => Promise<void>;
  loadTables: () => Promise<void>;
  startBulkDelete: (request: BulkDeleteRequest) => Promise<void>;
  cancel: (id: string) => Promise<void>;
  dismiss: (id: string) => Promise<void>;
  clearFinished: () => Promise<void>;
  closeNotice: () => void;
  /** Forget everything at sign-out. */
  reset: () => void;
}

const NONE: ReadonlySet<string> = new Set();

/** What each job was last seen doing, and who waits for a table's job to end. */
const lastStatus = new Map<string, BackgroundJobStatus>();
const listeners = new Map<string, Set<() => void>>();

/** Told when a job on `table` stops running: the rows it deleted are still listed until then. */
export function onTableSettled(table: string, listener: () => void): () => void {
  const set = listeners.get(table) ?? new Set<() => void>();
  set.add(listener);
  listeners.set(table, set);
  return () => {
    set.delete(listener);
  };
}

/**
 * The person's background work, as the portal's header shows it. The jobs live
 * on the server, so this only reads them: at sign-in, when the app comes to the
 * front, while one runs, and right after one is started here.
 */
export const useJobsStore = create<JobsState>((set, get) => ({
  jobs: [],
  deletable: NONE,
  notice: null,

  load: async () => {
    const { myBackgroundJobs } = await gqlRequest(CrmAppBackgroundJobsDocument, {});
    const jobs = myBackgroundJobs as BackgroundJob[];
    const settled = settledJobs(jobs, lastStatus);
    for (const job of settled) listeners.get(job.table)?.forEach((listener) => listener());
    const notices = settled.map(backgroundJobNotice).filter((notice) => notice !== null);
    set((state) => ({ jobs, notice: notices.at(-1) ?? state.notice }));
  },

  loadTables: async () => {
    const { bulkDeletableTables } = await gqlRequest(CrmAppBulkDeletableTablesDocument, {});
    set({ deletable: new Set(bulkDeletableTables) });
  },

  startBulkDelete: async (request) => {
    const { startBulkDelete } = await gqlRequest(CrmAppStartBulkDeleteDocument, {
      input: {
        table: request.table,
        mode: request.mode,
        variables: JSON.stringify(request.variables),
        ids: request.mode === 'SELECTED' ? [...request.ids] : null,
        label: request.label,
        url: '',
      },
    });
    // Counted as seen running, so a job that ends before the next read is still announced.
    lastStatus.set(startBulkDelete.id, 'RUNNING');
    await refresh();
  },

  cancel: async (id) => {
    await gqlRequest(CrmAppCancelBackgroundJobDocument, { id });
    await get().load();
  },

  dismiss: async (id) => {
    await gqlRequest(CrmAppDismissBackgroundJobDocument, { id });
    await get().load();
  },

  clearFinished: async () => {
    await gqlRequest(CrmAppClearBackgroundJobsDocument, {});
    await get().load();
  },

  closeNotice: () => set({ notice: null }),

  reset: () => {
    lastStatus.clear();
    set({ jobs: [], deletable: NONE, notice: null });
  },
}));

/** Read the jobs again after starting one: the work itself is under way even if this read fails. */
async function refresh(): Promise<void> {
  try {
    await useJobsStore.getState().load();
  } catch (error) {
    logs.crmApp.warn('crm-app/backgroundJobs', 'refresh', { error });
  }
}

/** A job was started by another operation (a re-score, a bulk email check): show it at once. */
export const jobStarted = (id: string): Promise<void> => {
  lastStatus.set(id, 'RUNNING');
  return refresh();
};
