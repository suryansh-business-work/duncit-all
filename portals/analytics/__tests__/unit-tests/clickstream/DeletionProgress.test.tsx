import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { notify } from '@duncit/dialogs';
import DeletionProgress from '../../../src/pages/clickstream/data/DeletionProgress';
import { CLICKSTREAM_CANCEL_DELETION, CLICKSTREAM_DELETION_STATUS } from '../../../src/pages/clickstream/data/queries';
import { byTestId, click, queryTestId, waitUntil } from '../../dom';
import { copy, mountWith } from '../../mocks/clickstream';

vi.mock('@duncit/table', () => import('../../mocks/table'));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: vi.fn(),
  notifyError: vi.fn(),
}));

const running = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: CLICKSTREAM_DELETION_STATUS, variables: { job_id: 'job-7' } },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      getClickstreamDeletionStatus: {
        __typename: 'ClickstreamDeletionStatus',
        job_id: 'job-7',
        status: 'RUNNING',
        total: 1000,
        processed: 250,
        failed: 2,
        failures: ['session_replay: file missing', 'session_replay: timeout'],
        current_type: 'session_replay',
        report: [],
        error: '',
        started_at: '2026-12-02T10:01:00.000Z',
        finished_at: null,
        ...over,
      },
    },
  },
});

beforeEach(() => vi.mocked(notify).mockClear());

describe('a running deletion', () => {
  it('shows its progress and every failure', async () => {
    await mountWith(<DeletionProgress jobId="job-7" canCancel pollMs={1000} />, [running()]);
    await waitUntil(() => expect(queryTestId('clickstream-deletion')).not.toBeNull());
    expect(byTestId('clickstream-deletion').textContent).toContain(copy('analytics.clickstream.delete.progress', { done: '250', total: '1,000' }));
    expect(byTestId('clickstream-deletion').textContent).toContain(copy('analytics.clickstream.delete.failures', { count: 2 }));
    expect(byTestId('clickstream-deletion').textContent).toContain('session_replay: timeout');
  });

  it('can be cancelled while it runs, by someone allowed to delete', async () => {
    const cancel: MockedResponse = { request: { query: CLICKSTREAM_CANCEL_DELETION, variables: { job_id: 'job-7' } }, result: { data: { cancelClickstreamDeletion: true } } };
    await mountWith(<DeletionProgress jobId="job-7" canCancel pollMs={1000} />, [running(), cancel]);
    await waitUntil(() => expect(queryTestId('clickstream-deletion-cancel')).not.toBeNull());
    await click(byTestId('clickstream-deletion-cancel'));
    await waitUntil(() => expect(notify).toHaveBeenCalledWith(copy('analytics.clickstream.delete.cancelAsked')));
  });

  it('offers no cancel to someone who may only preview', async () => {
    await mountWith(<DeletionProgress jobId="job-7" canCancel={false} pollMs={1000} />, [running()]);
    await waitUntil(() => expect(queryTestId('clickstream-deletion')).not.toBeNull());
    expect(queryTestId('clickstream-deletion-cancel')).toBeNull();
  });

  it('shows the server’s error when it failed', async () => {
    await mountWith(<DeletionProgress jobId="job-7" canCancel pollMs={1000} />, [running({ status: 'FAILED', error: 'Storage unreachable', finished_at: '2026-12-02T10:03:00.000Z' })]);
    await waitUntil(() => expect(byTestId('clickstream-deletion-status').textContent).toBe(copy('analytics.clickstream.delete.statusFailed')));
    expect(byTestId('clickstream-deletion').textContent).toContain('Storage unreachable');
    expect(queryTestId('clickstream-deletion-cancel')).toBeNull();
  });
});
