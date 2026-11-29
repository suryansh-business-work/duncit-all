import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import type { DocumentNode } from 'graphql';
import {
  APPLY_MEDIA_ORGANIZER_RUN,
  MEDIA_ORGANIZER_FILES_TABLE,
  MEDIA_ORGANIZER_RUNS,
  ROLLBACK_MEDIA_ORGANIZER_RUN,
  START_MEDIA_ORGANIZER,
} from '../../../src/pages/media-organizer/queries';
import { resetTableProbe } from '../../mocks/table-stub';
import { renderWithProviders } from '../../testkit';

const m = vi.hoisted(() => ({
  jobs: [] as Array<{ kind: string; status: string }>,
  confirm: vi.fn(),
  notifyError: vi.fn(),
  runFetches: 0,
}));
vi.mock('@duncit/shell', async (io) => ({
  ...(await io<typeof import('@duncit/shell')>()),
  useBackgroundJobs: () => ({ jobs: m.jobs }),
}));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  useConfirm: () => m.confirm,
  notifyError: m.notifyError,
}));
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));

import MediaOrganizerPage from '../../../src/pages/media-organizer';

const run = (over: Record<string, unknown> = {}) => ({
  __typename: 'MediaOrganizerRun',
  run_id: 'run-1',
  started_at: '2026-04-01T10:00:00.000Z',
  PENDING: 4,
  DONE: 2,
  IN_PLACE: 1,
  SHARED: 3,
  FAILED: 0,
  ROLLED_BACK: 0,
  ...over,
});

const runsMock = (runs = [run()]): MockedResponse => ({
  request: { query: MEDIA_ORGANIZER_RUNS },
  result: () => {
    m.runFetches += 1;
    return { data: { mediaOrganizerRuns: runs } };
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const job = { data: { startMediaOrganizer: { __typename: 'BackgroundJob', id: 'job-1' } } };

/** A mocked mutation that counts how often the server was asked. */
function mutationMock(
  query: DocumentNode,
  variables: Record<string, unknown>,
  result: { data: Record<string, unknown> } = job,
): MockedResponse & { called: () => number } {
  let calls = 0;
  return {
    request: { query, variables },
    result: () => {
      calls += 1;
      return result;
    },
    called: () => calls,
  };
}

beforeEach(() => {
  m.jobs = [];
  m.confirm.mockReset();
  m.notifyError.mockReset();
  m.runFetches = 0;
  resetTableProbe();
});

const mount = async (mocks: MockedResponse[] = []) => {
  renderWithProviders(<MediaOrganizerPage />, { mocks: [runsMock(), ...mocks] });
  await screen.findByTestId('media-organizer-view-run-1');
};

describe('Media organizer (moved from Tech)', () => {
  it('lists each run with its counts', async () => {
    await mount();
    expect(screen.getByRole('heading', { level: 1, name: 'Media Organizer' })).toBeInTheDocument();
    const row = within(screen.getByTestId('row-run-1'));
    expect(row.getByText('4')).toBeInTheDocument();
    expect(row.getByText('3')).toBeInTheDocument();
  });

  it('starts a dry run without asking', async () => {
    const start = mutationMock(START_MEDIA_ORGANIZER, { dry_run: true, url: '/' });
    await mount([start]);
    fireEvent.click(screen.getByTestId('media-organizer-dry-run'));
    await waitFor(() => expect(start.called()).toBe(1));
    expect(m.confirm).not.toHaveBeenCalled();
  });

  it('asks before a real run, and runs nothing when declined', async () => {
    m.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const start = mutationMock(START_MEDIA_ORGANIZER, { dry_run: false, url: '/' });
    await mount([start]);
    fireEvent.click(screen.getByTestId('media-organizer-start'));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledTimes(1));
    expect(start.called()).toBe(0);
    fireEvent.click(screen.getByTestId('media-organizer-start'));
    await waitFor(() => expect(start.called()).toBe(1));
  });

  it('reports a failed start with the server message', async () => {
    await mount([{ request: { query: START_MEDIA_ORGANIZER, variables: { dry_run: true, url: '/' } }, error: new Error('queue full') }]);
    fireEvent.click(screen.getByTestId('media-organizer-dry-run'));
    await waitFor(() => expect(m.notifyError).toHaveBeenCalledWith('queue full'));
  });

  it('applies a dry run after confirming how many files are pending', async () => {
    m.confirm.mockResolvedValue(true);
    const apply = mutationMock(APPLY_MEDIA_ORGANIZER_RUN, { run_id: 'run-1', url: '/' }, { data: { applyMediaOrganizerRun: { __typename: 'BackgroundJob', id: 'j' } } });
    await mount([apply]);
    fireEvent.click(screen.getByTestId('media-organizer-apply-run-1'));
    await waitFor(() => expect(apply.called()).toBe(1));
    expect(m.confirm).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('4') }));
  });

  it('rolls back destructively after confirming', async () => {
    m.confirm.mockResolvedValue(true);
    const rollback = mutationMock(ROLLBACK_MEDIA_ORGANIZER_RUN, { run_id: 'run-1', url: '/' }, { data: { rollbackMediaOrganizerRun: { __typename: 'BackgroundJob', id: 'j' } } });
    await mount([rollback]);
    fireEvent.click(screen.getByTestId('media-organizer-rollback-run-1'));
    await waitFor(() => expect(rollback.called()).toBe(1));
    expect(m.confirm).toHaveBeenCalledWith(expect.objectContaining({ destructive: true }));
  });

  it('disables apply and rollback for a run with nothing pending or done', async () => {
    renderWithProviders(<MediaOrganizerPage />, { mocks: [runsMock([run({ PENDING: 0, DONE: 0 })])] });
    await screen.findByTestId('media-organizer-view-run-1');
    expect(screen.getByTestId('media-organizer-apply-run-1')).toBeDisabled();
    expect(screen.getByTestId('media-organizer-rollback-run-1')).toBeDisabled();
  });

  it('warns and locks every action while an organizer job runs, and reloads once it stops', async () => {
    m.jobs = [{ kind: 'MEDIA_ORGANIZE', status: 'RUNNING' }];
    function Host() {
      const [, force] = useState(0);
      return (
        <>
          <button type="button" onClick={() => { m.jobs = []; force((n) => n + 1); }}>
            finish job
          </button>
          <MediaOrganizerPage />
        </>
      );
    }
    renderWithProviders(<Host />, { mocks: [runsMock()] });
    await screen.findByTestId('media-organizer-view-run-1');
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByTestId('media-organizer-start')).toBeDisabled();
    const before = m.runFetches;
    fireEvent.click(screen.getByRole('button', { name: 'finish job' }));
    await waitFor(() => expect(m.runFetches).toBeGreaterThan(before));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows a load error instead of runs', async () => {
    renderWithProviders(<MediaOrganizerPage />, { mocks: [{ request: { query: MEDIA_ORGANIZER_RUNS }, error: new Error('graphql down') }] });
    expect(await screen.findByText('The organizer runs could not be loaded.')).toBeInTheDocument();
  });

  it('opens the files of the chosen run', async () => {
    const files: MockedResponse = {
      request: { query: MEDIA_ORGANIZER_FILES_TABLE, variables: (vars: { run_id: string }) => vars.run_id === 'run-1' },
      result: {
        data: {
          mediaOrganizerFilesTable: {
            __typename: 'RelocationTablePage',
            total: 1,
            page: 1,
            page_size: 100,
            rows: [
              {
                __typename: 'MediaRelocation',
                id: 'f1',
                file_path: '/old/path/a.png',
                new_file_path: '/new/path/a.png',
                owners: ['pod:1', 'user:2'],
                status: 'DONE',
                error: '',
                references: 5,
                rewritten: 4,
              },
            ],
          },
        },
      },
    };
    await mount([files]);
    fireEvent.click(screen.getByTestId('media-organizer-view-run-1'));
    expect(await screen.findByText('/old/path/a.png')).toBeInTheDocument();
    expect(screen.getByText('pod:1, user:2')).toBeInTheDocument();
    expect(screen.getByText('Copied')).toBeInTheDocument();
  });
});
