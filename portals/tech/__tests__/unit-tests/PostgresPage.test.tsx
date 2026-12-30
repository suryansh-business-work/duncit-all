import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { backupSettings } from '../mocks/backups.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

const { tables } = vi.hoisted(() => ({ tables: {} as Record<string, unknown[]> }));
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: (_client: unknown, _doc: unknown, name: string) => async () => ({ rows: tables[name], total: tables[name].length }),
}));

import PostgresPage from '../../src/pages/database/postgres';

const STORAGE = { available: true, database: 'finance_test', version: '19.0', databaseBytes: 2048, backupsBytes: 1024, copiesBytes: 0, diskFreeBytes: 750, diskTotalBytes: 1000 };
const NIGHTLY = 'finance_test-20261228T204500Z.dump';
const BY_HAND = 'finance_test-20261229T101500Z-manual.dump';
const JOB = { id: 'j', kind: 'BACKUP', target: BY_HAND, status: 'SUCCEEDED', error: null, startedAt: '2026-12-29T10:15:00.000Z', finishedAt: null };

const refetchState = vi.fn(() => Promise.resolve({}));
const refetchStorage = vi.fn(() => Promise.resolve({}));
const given = (job: object | null, storage: object = STORAGE) => {
  ops.q.PostgresStorage = { data: { postgresStorage: storage }, refetch: refetchStorage };
  ops.q.PostgresBackupState = { data: { postgresBackupSettings: backupSettings(), postgresJob: job }, refetch: refetchState };
};
const rowOf = async (name: string) => (await screen.findByText(name)).closest('[role="row"]') as HTMLElement;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  resetOps();
  refetchState.mockClear().mockResolvedValue({});
  refetchStorage.mockClear().mockResolvedValue({});
  tables.postgresBackups = [
    { name: BY_HAND, trigger: 'MANUAL', sizeBytes: 1024, takenAt: '2026-12-29T10:15:00.000Z' },
    { name: NIGHTLY, trigger: 'SCHEDULED', sizeBytes: 2048, takenAt: '2026-12-28T20:45:00.000Z' },
  ];
  tables.postgresCopies = [
    { name: 'copy_a', sizeBytes: 4096, madeFrom: 'finance_test at noon' },
    { name: 'copy_b', sizeBytes: 4096, madeFrom: null },
  ];
  tables.postgresTableSizes = [{ name: 'finance.payment', sizeBytes: 512, records: 1234 }];
  given(null);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('what the page shows', () => {
  it('the room it takes, both backups, the copies and the tables', async () => {
    renderWithProviders(<PostgresPage />);
    expect(screen.getByText('finance_test · version 19.0')).toBeInTheDocument();
    expect(screen.getByText('750 B free of 1000 B')).toBeInTheDocument();
    expect(within(await rowOf(NIGHTLY)).getByText('Schedule')).toBeInTheDocument();
    expect(within(await rowOf(BY_HAND)).getByText('By hand')).toBeInTheDocument();
    expect(within(await rowOf('copy_a')).getByText('finance_test at noon')).toBeInTheDocument();
    expect(within(await rowOf('copy_b')).getByText('—')).toBeInTheDocument();
    expect(within(await rowOf('finance.payment')).getByText((1234).toLocaleString())).toBeInTheDocument();
    expect(screen.getByText('Automatic backups')).toBeInTheDocument();
  });

  it('that there is no PostgreSQL here, and nothing to press', () => {
    given(null, { ...STORAGE, available: false, database: null, version: null });
    renderWithProviders(<PostgresPage />);
    expect(screen.getByText('This environment has no PostgreSQL database yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back up now' })).toBeNull();
  });

  it('that it is loading, and what cannot be read', () => {
    ops.q.PostgresStorage = { loading: true };
    const { unmount } = renderWithProviders(<PostgresPage />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    unmount();
    ops.q.PostgresStorage = { error: new Error('no answer') };
    renderWithProviders(<PostgresPage />);
    expect(screen.getByText('PostgreSQL could not be read: no answer')).toBeInTheDocument();
  });

  it('that this person may not see the schedule', () => {
    ops.q.PostgresBackupState = { error: new Error('Access Denied') };
    renderWithProviders(<PostgresPage />);
    expect(screen.getByText('The backup schedule could not be read: Access Denied')).toBeInTheDocument();
    expect(screen.queryByText('Automatic backups')).toBeNull();
  });

  it.each([
    [{}, `The backup ${BY_HAND} is ready.`],
    [{ status: 'FAILED', error: 'disk full' }, 'The last backup failed: disk full'],
    [{ kind: 'CLONE', target: 'copy_a' }, 'The copy copy_a is ready.'],
    [{ kind: 'CLONE', target: 'copy_a', status: 'FAILED' }, /^The copy copy_a could not be made:/],
  ])('how the last work ended: %j', (job, text) => {
    given({ ...JOB, ...job });
    renderWithProviders(<PostgresPage />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back up now' })).toBeEnabled();
  });
});

describe('while something is being made', () => {
  it.each([
    ['BACKUP', `Making the backup ${BY_HAND}`],
    ['CLONE', `Making the copy ${BY_HAND}`],
  ])('%s: nothing else can be started, and the page looks again by itself', async (kind, text) => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    given({ ...JOB, kind, status: 'RUNNING' });
    refetchState.mockRejectedValueOnce(new Error('away'));
    refetchStorage.mockRejectedValue(new Error('away'));
    const { unmount } = renderWithProviders(<PostgresPage />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back up now' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Make a copy' })).toBeDisabled();
    await act(async () => vi.advanceTimersByTime(8000));
    expect(refetchState).toHaveBeenCalledTimes(2);
    unmount();
    expect(refetchStorage).toHaveBeenCalledTimes(1);
  });
});

describe('backups', () => {
  it('are started, and the page asks again', async () => {
    renderWithProviders(<PostgresPage />);
    press('Back up now');
    await waitFor(() => expect(mutation('RunPostgresBackup')).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(refetchState).toHaveBeenCalled());
    expect(ops.notifyError).not.toHaveBeenCalled();
  });

  it.each([
    [new Error('disk full'), 'disk full'],
    ['odd', 'That did not work. Try again.'],
  ])('that cannot be started say why', async (reason, text) => {
    ops.mut.RunPostgresBackup = vi.fn().mockRejectedValue(reason);
    renderWithProviders(<PostgresPage />);
    press('Back up now');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith(text));
  });

  it('are downloaded by a link that is opened at once', async () => {
    const open = vi.spyOn(globalThis, 'open').mockReturnValue(null);
    ops.mut.RequestPostgresBackupDownload = vi.fn().mockResolvedValueOnce({ data: { requestPostgresBackupDownload: { url: 'https://x.test/d' } } }).mockResolvedValueOnce({});
    renderWithProviders(<PostgresPage />);
    const button = within(await rowOf(NIGHTLY)).getByRole('button', { name: 'Download backup' });
    fireEvent.click(button);
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://x.test/d', '_blank', 'noopener'));
    expect(mutation('RequestPostgresBackupDownload')).toHaveBeenCalledWith({ variables: { name: NIGHTLY } });
    fireEvent.click(button);
    await waitFor(() => expect(mutation('RequestPostgresBackupDownload')).toHaveBeenCalledTimes(2));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it.each([
    [new Error('gone'), 'gone'],
    ['odd', 'That did not work. Try again.'],
  ])('that cannot be downloaded say why', async (reason, text) => {
    ops.mut.RequestPostgresBackupDownload = vi.fn().mockRejectedValue(reason);
    renderWithProviders(<PostgresPage />);
    fireEvent.click(within(await rowOf(NIGHTLY)).getByRole('button', { name: 'Download backup' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith(text));
  });

  it('are deleted only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<PostgresPage />);
    const button = within(await rowOf(NIGHTLY)).getByRole('button', { name: 'Delete backup' });
    fireEvent.click(button);
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledWith(expect.objectContaining({ destructive: true, message: `${NIGHTLY} is removed from the server for good.` })));
    expect(mutation('DeletePostgresBackup')).not.toHaveBeenCalled();
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Backup deleted.'));
    expect(mutation('DeletePostgresBackup')).toHaveBeenCalledWith({ variables: { name: NIGHTLY } });
  });

  it('are made when the schedule says, which can be changed', async () => {
    renderWithProviders(<PostgresPage />);
    fireEvent.change(screen.getByDisplayValue('7'), { target: { value: '20' } });
    press('Save schedule');
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Backup schedule saved.'));
    expect(mutation('SavePostgresBackupSettings')).toHaveBeenCalledWith({ variables: { input: { enabled: true, frequency: 'DAILY', timeOfDay: '03:00', weekday: 1, keepLast: 20 } } });
  });
});

describe('copies', () => {
  const name = () => screen.getByLabelText('Name of the copy');

  it('are made of the live database under a name that is checked first', async () => {
    renderWithProviders(<PostgresPage />);
    press('Make a copy');
    expect(screen.getByText(/The live database is only read/)).toBeInTheDocument();
    fireEvent.change(name(), { target: { value: 'My Copy' } });
    press('Make the copy');
    expect(await screen.findByText('Small letters, numbers and _ only, 40 characters at most.')).toBeInTheDocument();
    expect(mutation('ClonePostgresDatabase')).not.toHaveBeenCalled();
    fireEvent.change(name(), { target: { value: ' before_diwali ' } });
    press('Make the copy');
    await waitFor(() => expect(mutation('ClonePostgresDatabase')).toHaveBeenCalledWith({ variables: { input: { name: 'before_diwali', backup: null } } }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('are made of a backup, and the dialog stays when that fails', async () => {
    ops.mut.ClonePostgresDatabase = vi.fn().mockRejectedValue(new Error('There already is a copy'));
    renderWithProviders(<PostgresPage />);
    fireEvent.click(within(await rowOf(NIGHTLY)).getByRole('button', { name: 'Make a copy of this backup' }));
    expect(screen.getByText(`The copy is made of the backup ${NIGHTLY}.`)).toBeInTheDocument();
    fireEvent.change(name(), { target: { value: 'x' } });
    press('Make the copy');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('There already is a copy'));
    expect(mutation('ClonePostgresDatabase')).toHaveBeenCalledWith({ variables: { input: { name: 'x', backup: NIGHTLY } } });
    press('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('cannot be asked for twice, and the question stays until it is answered', async () => {
    ops.mutLoading.ClonePostgresDatabase = true;
    renderWithProviders(<PostgresPage />);
    expect(screen.getByRole('button', { name: 'Make a copy' })).toBeDisabled();
    fireEvent.click(within(await rowOf(NIGHTLY)).getByRole('button', { name: 'Make a copy of this backup' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(name()).toBeInTheDocument();
  });

  it('are deleted only after a yes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<PostgresPage />);
    const button = within(await rowOf('copy_a')).getByRole('button', { name: 'Delete copy' });
    fireEvent.click(button);
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation('DeletePostgresCopy')).not.toHaveBeenCalled();
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Copy deleted.'));
    expect(mutation('DeletePostgresCopy')).toHaveBeenCalledWith({ variables: { name: 'copy_a' } });
  });
});

it('reads everything again when asked', async () => {
  renderWithProviders(<PostgresPage />);
  // The first is the page's own; every table has one too.
  fireEvent.click(screen.getAllByRole('button', { name: 'Refresh' })[0]);
  await waitFor(() => expect(refetchStorage).toHaveBeenCalledTimes(1));
});
