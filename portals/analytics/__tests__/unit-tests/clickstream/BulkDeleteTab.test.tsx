import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import type { MockedResponse } from '@apollo/client/testing';
import BulkDeleteTab from '../../../src/pages/clickstream/data/BulkDeleteTab';
import {
  CLICKSTREAM_BULK_DELETE,
  CLICKSTREAM_DATA_TYPES,
  CLICKSTREAM_DELETE_PREVIEW,
  CLICKSTREAM_DELETION_STATUS,
} from '../../../src/pages/clickstream/data/queries';
import { byTestId, click, queryTestId, settle, waitUntil } from '../../dom';
import { copy, mountWith, typeText } from '../../mocks/clickstream';

vi.mock('@duncit/table', () => import('../../mocks/table'));

const types: MockedResponse = {
  request: { query: CLICKSTREAM_DATA_TYPES },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      listClickstreamDataTypes: [
        { __typename: 'ClickstreamDataTypeInfo', key: 'raw_clickstream', retention: '30 days', description: 'Every raw event', field_level: false, has_files: false },
        { __typename: 'ClickstreamDataTypeInfo', key: 'session_replay', retention: '7 days', description: 'Replay chunks', field_level: false, has_files: true },
      ],
    },
  },
};

const preview: MockedResponse = {
  request: {
    query: CLICKSTREAM_DELETE_PREVIEW,
    variables: (vars: Record<string, { data_types: string[]; condition: string; older_than_days?: number }>) =>
      vars.input.condition === 'OLDER_THAN' && vars.input.older_than_days === 90 && vars.input.data_types.join() === 'raw_clickstream',
  },
  result: {
    data: {
      previewClickstreamDelete: {
        __typename: 'ClickstreamDeletionPreview',
        preview_id: 'p1',
        environment: 'staging',
        scope: 'Raw events older than 90 days (Asia/Kolkata)',
        timezone: 'Asia/Kolkata',
        as_of: '2026-12-02T10:00:00.000Z',
        expires_at: '2026-12-02T10:15:00.000Z',
        counts: [{ __typename: 'ClickstreamDeletionCount', data_type: 'raw_clickstream', rows: 1200, bytes: 2048000, files: 0, action: 'DELETE' }],
        total_rows: 1200,
        total_files: 0,
        recoverable_bytes: 2048000,
        skipped: [],
        note: '',
      },
    },
  },
};

const started: MockedResponse = {
  request: { query: CLICKSTREAM_BULK_DELETE, variables: { preview_id: 'p1', confirm: true, reason: 'GDPR erasure request 42' } },
  result: { data: { bulkClickstreamDelete: { __typename: 'ClickstreamDeletionStarted', job_id: 'job-1', already_started: false } } },
};

const status = (state: string, processed: number) => ({
  __typename: 'ClickstreamDeletionStatus',
  job_id: 'job-1',
  status: state,
  total: 1200,
  processed,
  failed: 0,
  failures: [],
  current_type: state === 'RUNNING' ? 'raw_clickstream' : null,
  report: state === 'COMPLETED' ? [{ __typename: 'ClickstreamDeletionReportRow', data_type: 'raw_clickstream', rows: 1200, files: 0, bytes: 2048000 }] : [],
  error: '',
  started_at: '2026-12-02T10:01:00.000Z',
  finished_at: state === 'COMPLETED' ? '2026-12-02T10:02:00.000Z' : null,
});

/** RUNNING once, then COMPLETED for as long as it is asked — counting every ask. */
function statusMocks() {
  const calls = { count: 0 };
  const ask = () => {
    calls.count += 1;
    return true;
  };
  const running: MockedResponse = { request: { query: CLICKSTREAM_DELETION_STATUS, variables: ask }, result: { data: { getClickstreamDeletionStatus: status('RUNNING', 400) } } };
  const done: MockedResponse = {
    request: { query: CLICKSTREAM_DELETION_STATUS, variables: ask },
    maxUsageCount: Number.POSITIVE_INFINITY,
    result: { data: { getClickstreamDeletionStatus: status('COMPLETED', 1200) } },
  };
  return { calls, mocks: [running, done] };
}

/** Picks one option in a MUI multiple select, then closes the list. */
async function pickMulti(testId: string, optionText: string) {
  const combobox = byTestId(testId).closest('.MuiInputBase-root')?.querySelector<HTMLElement>('[role="combobox"]');
  if (!combobox) throw new Error(`no select behind ${testId}`);
  await act(async () => {
    combobox.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
  });
  await waitUntil(() => expect(document.querySelector('[role="option"]')).not.toBeNull());
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((one) => one.textContent?.includes(optionText));
  await click(option as HTMLElement);
  await act(async () => {
    document.querySelector('[role="listbox"]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
}

async function previewDeletion() {
  await waitUntil(() => expect(queryTestId('clickstream-delete-scope-form')).not.toBeNull());
  await pickMulti('clickstream-delete-types', 'raw_clickstream');
  await click(byTestId('clickstream-delete-preview'));
  await waitUntil(() => expect(queryTestId('clickstream-delete-preview-result')).not.toBeNull());
}

describe('Bulk delete', () => {
  it('refuses to preview without a data type', async () => {
    await mountWith(<BulkDeleteTab canExecute />, [types]);
    await waitUntil(() => expect(queryTestId('clickstream-delete-scope-form')).not.toBeNull());
    await click(byTestId('clickstream-delete-preview'));
    await waitUntil(() => expect(document.body.textContent).toContain(copy('analytics.clickstream.delete.typesRequired')));
    expect(queryTestId('clickstream-delete-preview-result')).toBeNull();
  });

  it('previews exactly what would go, in words, without deleting anything', async () => {
    await mountWith(<BulkDeleteTab canExecute={false} />, [types, preview]);
    await previewDeletion();
    expect(byTestId('clickstream-delete-scope-text').textContent).toBe('Raw events older than 90 days (Asia/Kolkata)');
    expect(byTestId('clickstream-delete-totals').textContent).toContain('1,200');
    // A person who may preview but not delete sees no delete button.
    expect(document.body.textContent).toContain(copy('analytics.clickstream.delete.previewOnly'));
    expect(queryTestId('clickstream-delete-start')).toBeNull();
  });

  it('starts only once DELETE is typed exactly with a reason, then follows the job until it completes', async () => {
    const { calls, mocks } = statusMocks();
    await mountWith(<BulkDeleteTab canExecute pollMs={30} />, [types, preview, started, ...mocks]);
    await previewDeletion();
    await click(byTestId('clickstream-delete-start'));
    await waitUntil(() => expect(queryTestId('clickstream-delete-confirm-form')).not.toBeNull());
    const confirm = byTestId('clickstream-delete-confirm') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await typeText(byTestId('clickstream-delete-word'), 'delete');
    expect((byTestId('clickstream-delete-confirm') as HTMLButtonElement).disabled).toBe(true);
    await typeText(byTestId('clickstream-delete-word'), 'DELETE');
    await typeText(byTestId('clickstream-delete-reason'), 'GDPR erasure request 42');
    await waitUntil(() => expect((byTestId('clickstream-delete-confirm') as HTMLButtonElement).disabled).toBe(false));
    await click(byTestId('clickstream-delete-confirm'));
    await waitUntil(() => expect(queryTestId('clickstream-deletion')).not.toBeNull());
    await waitUntil(() => expect(byTestId('clickstream-deletion-status').textContent).toBe(copy('analytics.clickstream.delete.statusCompleted')));
    expect(queryTestId('clickstream-deletion-cancel')).toBeNull();
    const finished = calls.count;
    await settle(250);
    expect(calls.count).toBe(finished);
  });
});
