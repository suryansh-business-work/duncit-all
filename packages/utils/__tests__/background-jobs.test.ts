import { describe, expect, it } from 'vitest';
import {
  backgroundJobNotice,
  isJobRunning,
  JOB_FAILED_KEYS,
  JOB_STATUS_KEYS,
  JOB_TITLE_KEYS,
  jobPercent,
  overallPercent,
  settledJobs,
  type BackgroundJob,
  type BackgroundJobStatus,
} from '../src';

const job = (o: Partial<BackgroundJob> = {}): BackgroundJob => ({
  id: 'j1',
  kind: 'BULK_DELETE',
  table: 'venueLeadsTable',
  label: 'Venue Leads',
  url: '',
  mode: 'ALL',
  status: 'RUNNING',
  total: 40,
  succeeded: 10,
  failed: 2,
  failures: [],
  error_message: '',
  created_at: '2026-12-01T10:00:00.000Z',
  finished_at: null,
  ...o,
});

describe('progress', () => {
  it('reads a completed job as done, an empty one as 0, and never passes the total', () => {
    expect(isJobRunning(job())).toBe(true);
    expect(isJobRunning(job({ status: 'CANCELLED' }))).toBe(false);
    expect(jobPercent(job())).toBe(30);
    expect(jobPercent(job({ status: 'COMPLETED', succeeded: 1 }))).toBe(100);
    expect(jobPercent(job({ total: 0 }))).toBe(0);
    expect(jobPercent(job({ status: 'FAILED', succeeded: 60 }))).toBe(100);
  });

  it('weighs running jobs by size and ignores finished ones', () => {
    expect(overallPercent([])).toBe(0);
    expect(overallPercent([job({ status: 'COMPLETED' })])).toBe(0);
    expect(
      overallPercent([
        job({ total: 10, succeeded: 10, failed: 0 }),
        job({ total: 990, succeeded: 0, failed: 0 }),
        job({ status: 'COMPLETED', total: 500, succeeded: 500 }),
      ]),
    ).toBe(1);
  });
});

describe('words', () => {
  it('names every kind at every status, and what did not land', () => {
    for (const kind of Object.keys(JOB_TITLE_KEYS) as BackgroundJob['kind'][]) {
      for (const status of Object.keys(JOB_STATUS_KEYS) as BackgroundJobStatus[]) {
        expect(JOB_TITLE_KEYS[kind][status]).toMatch(/^shell\.jobs\./);
      }
      expect(JOB_FAILED_KEYS[kind]).toMatch(/^shell\.jobs\./);
    }
  });

  it('says how a job ended: stopped, partly done or done; nothing while it runs or after a cancel', () => {
    expect(backgroundJobNotice(job({ status: 'FAILED', error_message: 'Access Denied' }))).toEqual({
      tone: 'error',
      key: 'shell.jobs.stoppedNotice',
      vars: { label: 'Venue Leads', reason: 'Access Denied' },
    });
    expect(backgroundJobNotice(job({ status: 'COMPLETED', kind: 'EMAIL_VERIFY' }))).toMatchObject({
      tone: 'warning',
      key: 'shell.jobs.verifyPartialNotice',
      vars: { checked: 10, failed: 2 },
    });
    expect(backgroundJobNotice(job({ status: 'COMPLETED', failed: 0 }))).toMatchObject({
      tone: 'success',
      key: 'shell.jobs.doneNotice',
      count: 10,
    });
    expect(backgroundJobNotice(job())).toBeNull();
    expect(backgroundJobNotice(job({ status: 'CANCELLED' }))).toBeNull();
  });
});

describe('settledJobs', () => {
  it('reports a job once, and only when it was seen running', () => {
    const last = new Map<string, BackgroundJobStatus>();
    expect(settledJobs([job(), job({ id: 'old', status: 'COMPLETED' })], last)).toEqual([]);
    const done = job({ status: 'COMPLETED' });
    expect(settledJobs([done], last)).toEqual([done]);
    expect(settledJobs([done], last)).toEqual([]);
  });
});
