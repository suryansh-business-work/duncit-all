import type { ConfigState } from '../config/clickstreamConfig.store';
import type { JobSchedule } from './clickstreamScheduler.model';

/** What every scheduled job is handed, and what it answers. */

export interface JobContext {
  dryRun: boolean;
  batchSize: number;
  /** Epoch ms: stop between batches after this and leave the rest for next time. */
  deadline: number;
  isCancelled: () => Promise<boolean>;
  now: Date;
  config: ConfigState;
}

export interface JobResult {
  processed: number;
  deleted: number;
  failed: number;
  bytes_recovered: number;
  details: Record<string, unknown>;
}

export interface ClickstreamJobDefinition {
  key: string;
  label: string;
  description: string;
  /** A server switch that must be on for the job to run (skipped otherwise). */
  feature: string | null;
  schedule: Partial<JobSchedule> & Pick<JobSchedule, 'kind'>;
  window?: { start: string; end: string };
  run: (ctx: JobContext) => Promise<JobResult>;
}

export const emptyResult = (details: Record<string, unknown> = {}): JobResult => ({ processed: 0, deleted: 0, failed: 0, bytes_recovered: 0, details });
