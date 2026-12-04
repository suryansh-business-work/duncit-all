import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { notifySuccess } from '@duncit/dialogs';
import JobsTab from '../../../src/pages/clickstream/scheduler/JobsTab';
import { CLICKSTREAM_JOBS, MANAGE_CLICKSTREAM_JOB, RUN_CLICKSTREAM_JOB } from '../../../src/pages/clickstream/scheduler/queries';
import { byTestId, click, queryTestId, waitUntil } from '../../dom';
import { copy, mountWith, typeText } from '../../mocks/clickstream';

vi.mock('@duncit/table', () => import('../../mocks/table'));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

const job = {
  __typename: 'ClickstreamJob',
  key: 'retention_cleanup',
  label: 'Retention cleanup',
  description: 'Removes data past its retention',
  feature: 'retention_jobs',
  enabled: true,
  paused: false,
  schedule: { __typename: 'ClickstreamJobSchedule', kind: 'DAILY', every_minutes: 0, minute: 0, time_of_day: '03:00', weekday: 0, day_of_month: 1, cron: '' },
  timezone: 'Asia/Kolkata',
  window_start: '',
  window_end: '',
  max_duration_minutes: 30,
  batch_size: 1000,
  retry_count: 2,
  retry_interval_minutes: 10,
  concurrency: 1,
  max_cpu_pct: 60,
  running: false,
  next_run_at: '2026-12-03T03:00:00.000Z',
  last_run_at: null,
  last_status: 'SUCCEEDED',
  last_error: '',
  upcoming: [],
};

const jobs: MockedResponse = { request: { query: CLICKSTREAM_JOBS }, maxUsageCount: Number.POSITIVE_INFINITY, result: { data: { listClickstreamSchedulerJobs: [job] } } };

const run = (dryRun: boolean): MockedResponse => ({
  request: { query: RUN_CLICKSTREAM_JOB, variables: { job_key: 'retention_cleanup', dry_run: dryRun } },
  result: {
    data: {
      runClickstreamJob: {
        __typename: 'ClickstreamJobRun',
        id: 'run-1',
        job_key: 'retention_cleanup',
        status: 'RUNNING',
        trigger: 'MANUAL',
        dry_run: dryRun,
        attempt: 1,
        started_at: '2026-12-02T10:00:00.000Z',
        completed_at: null,
        duration_ms: 0,
        processed: 0,
        deleted: 0,
        failed: 0,
        bytes_recovered: 0,
        error: '',
        details_json: '{}',
      },
    },
  },
});

const openMenu = async () => {
  await waitUntil(() => expect(queryTestId('row-actions-menu')).not.toBeNull());
  await click(byTestId('row-actions-menu'));
};

beforeEach(() => vi.mocked(notifySuccess).mockClear());

describe('Scheduled jobs', () => {
  it('lists each job with its schedule in words and its state', async () => {
    await mountWith(<JobsTab canManage={false} />, [jobs]);
    await waitUntil(() => expect(document.querySelectorAll('[data-testid="table-row"]')).toHaveLength(1));
    const row = document.querySelector('[data-testid="table-row"]') as HTMLElement;
    expect(row.textContent).toContain('Retention cleanup');
    expect(row.textContent).toContain(copy('analytics.clickstream.jobs.textDaily', { time: '03:00', zone: 'Asia/Kolkata' }));
    expect(row.textContent).toContain(copy('analytics.clickstream.jobs.active'));
    // Read-only: no menu.
    expect(queryTestId('row-actions-menu')).toBeNull();
  });

  it('runs a job as a dry run from its menu', async () => {
    await mountWith(<JobsTab canManage />, [jobs, run(true)]);
    await openMenu();
    await click(byTestId('row-actions-menu-DRY_RUN'));
    await waitUntil(() => expect(notifySuccess).toHaveBeenCalledWith(copy('analytics.clickstream.jobs.dryRunStarted', { job: 'Retention cleanup' })));
  });

  it('pauses a job only after a reason', async () => {
    const paused: MockedResponse = {
      request: { query: MANAGE_CLICKSTREAM_JOB, variables: { input: { key: 'retention_cleanup', action: 'PAUSE', reason: 'storage migration tonight' } } },
      result: { data: { manageClickstreamScheduler: { ...job, paused: true } } },
    };
    await mountWith(<JobsTab canManage />, [jobs, paused]);
    await openMenu();
    await click(byTestId('row-actions-menu-PAUSE'));
    await waitUntil(() => expect(queryTestId('clickstream-reason-input')).not.toBeNull());
    await typeText(byTestId('clickstream-reason-input'), 'storage migration tonight');
    await click(byTestId('clickstream-reason-submit'));
    await waitUntil(() => expect(notifySuccess).toHaveBeenCalledWith(copy('analytics.clickstream.state.saved')));
  });
});
