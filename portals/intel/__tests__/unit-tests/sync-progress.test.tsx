import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { IntelConnector, IntelDatabaseCollection, IntelSourceCard, IntelSyncProgress, IntelSyncRun } from '@duncit/gql-types';
import { INTEL_CONNECTORS, INTEL_ENTRY_OPTIONS, INTEL_PICKERS_MONGO, INTEL_SET_CONNECTOR_PAUSED, INTEL_SYNC_CONNECTOR, INTEL_SYNC_PROGRESS, INTEL_SYNC_RUNS, INTEL_UPDATE_CONNECTOR } from '../../src/graphql/admin';
import { INTEL_DATABASE_COLLECTIONS, INTEL_DATABASE_INFO } from '../../src/graphql/database';
import ConnectorStatusChip from '../../src/components/sync/ConnectorStatusChip';
import ScheduleLine from '../../src/components/sync/ScheduleLine';
import SyncProgressBar from '../../src/components/sync/SyncProgressBar';
import { untilTime } from '../../src/lib/time';
import { averagePercent, useSyncProgress } from '../../src/lib/useSyncProgress';
import SourceCard from '../../src/pages/chat/SourceCard';
import StartScreen from '../../src/pages/chat/StartScreen';
import ConnectorsSection from '../../src/pages/settings/connectors';
import ConnectorCard from '../../src/pages/settings/connectors/ConnectorCard';
import SyncPage from '../../src/pages/sync';
import { bootstrap, connectorFixture, renderWithProviders, syncProgress } from '../testkit';

const boot = vi.hoisted(() => ({ value: null as unknown, refetch: null as unknown as () => void }));
vi.mock('../../src/components/IntelBootstrap', () => ({ useBootstrap: () => ({ data: boot.value, loading: false, error: null, refetch: boot.refetch }) }));
vi.mock('@duncit/table', async (importOriginal) => ({ ...(await importOriginal<object>()), DuncitTable: (await import('../table-probe')).TableProbe }));

beforeEach(() => {
  boot.value = bootstrap();
  boot.refetch = vi.fn();
});

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${Object.values(options.vars).join(',')}` : key);

/** The progress query: one answer after another, the last one repeated. */
function progressMock(...answers: IntelSyncProgress[][]) {
  const result = vi.fn(() => ({ data: { intelSyncProgress: answers[Math.min(result.mock.calls.length - 1, answers.length - 1)] } }));
  return { mock: { request: { query: INTEL_SYNC_PROGRESS }, result, maxUsageCount: 50 }, result };
}
const entries = { request: { query: INTEL_ENTRY_OPTIONS, variables: { kind: 'MONGODB' } }, result: { data: { intelEntryOptions: [{ __typename: 'IntelEntryOption', id: 'staging', name: 'Duncit database', description: '', is_default: false, last_test_ok: null, environment: 'STAGING', builtin: true }] } } };
const noNumbers = { request: { query: INTEL_DATABASE_INFO, variables: () => true }, result: { data: { intelDatabaseInfo: { __typename: 'IntelDatabaseInfo', connector_id: 'k1', database: 'duncit-staging', storage: null, permitted: 0, protected: 0, error: 'offline', collected_at: new Date().toISOString() } } }, maxUsageCount: 10 };
const bar = () => screen.findByRole('progressbar', { name: /^intel\.sync\.progress\.label/ });

describe('SyncProgressBar', () => {
  it('shows the percentage, what is being read and what was done so far', () => {
    render(<SyncProgressBar run={syncProgress()} name="Staging database" />);
    const el = screen.getByRole('progressbar', { name: 'intel.sync.progress.label:Staging database' });
    expect(el).toHaveAttribute('aria-valuenow', '42');
    expect(el).toHaveAttribute('aria-valuetext', 'intel.sync.progress.percent:42, intel.sync.progress.readingItem:pods');
    expect(screen.getByText('intel.sync.progress.percent:42')).toBeInTheDocument();
    expect(screen.getByText('intel.sync.progress.counts:12,1,1')).toBeInTheDocument();
  });

  it('is a moving bar without a percentage while the sync waits its turn', () => {
    render(<SyncProgressBar run={syncProgress({ status: 'QUEUED', percent: 0 })} name="Slack" />);
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'intel.sync.progress.queued');
    expect(screen.queryByText(/progress\.percent/)).not.toBeInTheDocument();
    expect(screen.queryByText(/progress\.counts/)).not.toBeInTheDocument();
  });

  it.each([
    ['STARTING', '', 'intel.sync.progress.starting'],
    ['READING', '', 'intel.sync.progress.reading'],
    ['CLEANING', 'pods', 'intel.sync.progress.cleaning'],
    ['SOMETHING_NEW', 'pods', 'intel.sync.progress.starting'],
  ])('says where a run in %s is', (stage, item, label) => {
    render(<SyncProgressBar run={syncProgress({ stage, item })} name="x" />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('ScheduleLine', () => {
  it('says when the connector syncs by itself next', () => {
    render(<ScheduleLine connector={connectorFixture({ next_sync_at: new Date(Date.now() + 12 * 60_000 + 500).toISOString() })} />);
    expect(screen.getByText('intel.sync.schedule.ON:intel.time.inMinutes:12')).toBeInTheDocument();
  });

  it.each(['PAUSED', 'PAUSED_ALL', 'OFF', 'DISABLED'])('says why it does not: %s', (schedule) => {
    render(<ScheduleLine connector={connectorFixture({ schedule })} />);
    expect(screen.getByText(`intel.sync.schedule.${schedule}`)).toBeInTheDocument();
  });
});

describe('untilTime', () => {
  const now = Date.parse('2026-12-01T08:00:00Z');
  const inMinutes = (n: number) => new Date(now + n * 60_000).toISOString();
  it('counts down, and gives a date for what is further away than a day', () => {
    expect(untilTime(null, t, now)).toBe('intel.time.soon');
    expect(untilTime('nonsense', t, now)).toBe('intel.time.soon');
    expect(untilTime(inMinutes(-30), t, now)).toBe('intel.time.soon');
    expect(untilTime(inMinutes(59), t, now)).toBe('intel.time.inMinutes:59');
    expect(untilTime(inMinutes(180), t, now)).toBe('intel.time.inHours:3');
    expect(untilTime(inMinutes(3 * 24 * 60), t, now)).not.toMatch(/intel\.time/);
  });
});

describe('ConnectorStatusChip', () => {
  it.each([
    ['a sync under way', connectorFixture({ status: 'OK' }), true, 'SYNCING'],
    ['a connector with nothing to read yet', connectorFixture({ status: 'OK', setup_needed: 'No collection' }), false, 'SETUP_NEEDED'],
    ['an error before a missing choice', connectorFixture({ status: 'ERROR', setup_needed: 'No collection' }), false, 'ERROR'],
    ['a healthy connector', connectorFixture(), false, 'OK'],
    ['an unknown state', connectorFixture({ status: 'NEW' }), false, 'IDLE'],
  ])('names %s', (_what, connector, syncing, status) => {
    render(<ConnectorStatusChip connector={connector} syncing={syncing} />);
    expect(screen.getByText(`intel.sync.status.${status}`)).toBeInTheDocument();
  });
});

describe('useSyncProgress', () => {
  function Probe({ onSettled }: Readonly<{ onSettled?: () => void }>) {
    const progress = useSyncProgress(onSettled);
    return (
      <div>
        <span data-testid="of">{progress.of('k1')?.status ?? 'none'}</span>
        <span data-testid="count">{progress.runs.length}</span>
        <button type="button" onClick={() => progress.refetch()}>again</button>
      </div>
    );
  }

  it('follows a connector’s running sync before one waiting behind it, and tells when one ended', async () => {
    const onSettled = vi.fn();
    const { mock } = progressMock([syncProgress({ run_id: 'r2', status: 'QUEUED' }), syncProgress()], [syncProgress({ run_id: 'r2' })], []);
    renderWithProviders(<Probe onSettled={onSettled} />, { mocks: [mock] });
    expect(await screen.findByText('RUNNING')).toBeInTheDocument();
    expect(screen.getByTestId('count')).toHaveTextContent('2');
    expect(onSettled).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'again' }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'again' }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('of')).toHaveTextContent('none');
  });

  it('asks again by itself every two seconds while something runs, and rarely when nothing does', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { mock, result } = progressMock([syncProgress()], [syncProgress({ percent: 90 })], []);
      renderWithProviders(<Probe />, { mocks: [mock] });
      await waitFor(() => expect(result).toHaveBeenCalledTimes(1));
      expect(await screen.findByText('RUNNING')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(2100));
      await waitFor(() => expect(result).toHaveBeenCalledTimes(2));
      await act(() => vi.advanceTimersByTimeAsync(2100));
      await waitFor(() => expect(screen.getByTestId('of')).toHaveTextContent('none'));
      const calls = result.mock.calls.length;
      await act(() => vi.advanceTimersByTimeAsync(6000));
      expect(result).toHaveBeenCalledTimes(calls);
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      await waitFor(() => expect(result.mock.calls.length).toBeGreaterThan(calls));
    } finally {
      vi.useRealTimers();
    }
  });

  it('averages a source’s syncs', () => {
    expect(averagePercent([])).toBe(0);
    expect(averagePercent([syncProgress({ percent: 10 }), syncProgress({ percent: 41 })])).toBe(25);
  });
});

describe('a connector card', () => {
  const actions = { testing: false, discovering: false, test: vi.fn(), toggle: vi.fn(), sync: vi.fn(() => Promise.resolve()), discover: vi.fn(), setToolClass: vi.fn(), remove: vi.fn() };
  const card = (over: Partial<IntelConnector>, run: IntelSyncProgress | null = null) =>
    renderWithProviders(<ConnectorCard connector={connectorFixture(over)} builtin actions={actions as never} run={run} testResult={null} onEdit={vi.fn()} />, { mocks: [noNumbers] as never });

  it.each(['MONGODB', 'MCP', 'SLACK', 'GMAIL', 'GITHUB'])('shows the loader with its percentage for a %s connector, and no second Sync', async (kind) => {
    card({ kind }, syncProgress({ kind }));
    expect(await bar()).toHaveAttribute('aria-valuenow', '42');
    expect(screen.getByText('intel.sync.status.SYNCING')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'intel.sync.progress.syncing' })).toBeDisabled();
  });

  it('can be synced when nothing runs', () => {
    card({ kind: 'SLACK' });
    fireEvent.click(screen.getByRole('button', { name: 'intel.sync.syncNow' }));
    expect(actions.sync).toHaveBeenCalledWith(expect.objectContaining({ id: 'k1' }), false);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it.each([
    ['MONGODB', 'intel.settings.connectors.builtinNoCollections'],
    ['SLACK', 'intel.settings.connectors.noChannels'],
    ['GITHUB', 'Choose a repository.'],
  ])('says what a %s connector is still missing instead of calling it healthy', (kind, text) => {
    card({ kind, setup_needed: 'Choose a repository.' });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByText('intel.sync.status.SETUP_NEEDED')).toBeInTheDocument();
    expect(screen.queryByText('intel.sync.status.OK')).not.toBeInTheDocument();
  });
});

describe('Settings › Database Connectors', () => {
  const list = (rows: IntelConnector[]) => ({ request: { query: INTEL_CONNECTORS, variables: { kind: 'MONGODB' } }, result: { data: { intelConnectors: rows } }, maxUsageCount: 10 });
  const pickers = { request: { query: INTEL_PICKERS_MONGO, variables: () => true }, result: { data: { intelMongoCollections: ['pods', 'users'] } }, maxUsageCount: 5 };

  it('shows the loader right after Sync, and the new state once it ends', async () => {
    const before = { ...list([connectorFixture()]), maxUsageCount: 1 };
    const after = list([connectorFixture({ indexed_count: 77 })]);
    const { mock } = progressMock([], [syncProgress()], []);
    const sync = { request: { query: INTEL_SYNC_CONNECTOR, variables: { id: 'k1', full: false } }, result: { data: { intelSyncConnector: 'r1' } } };
    renderWithProviders(<ConnectorsSection kind="MONGODB" />, { mocks: [before, entries, mock, sync, noNumbers, after] as never });
    fireEvent.click(await screen.findByRole('button', { name: 'intel.sync.syncNow' }));
    expect(await bar()).toHaveAttribute('aria-valuenow', '42');
    expect(await screen.findByText(/connectors\.freshness:.*,77/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('progressbar', { name: /progress\.label/ })).not.toBeInTheDocument(), { timeout: 6000 });
    expect(screen.getByRole('button', { name: 'intel.sync.syncNow' })).toBeEnabled();
  }, 15_000);

  it('switches a database between every safe collection and chosen ones, and saves the choice', async () => {
    const save = vi.fn(() => ({ data: { intelUpdateConnector: connectorFixture() } }));
    const update = { request: { query: INTEL_UPDATE_CONNECTOR, variables: () => true }, result: save };
    const { mock } = progressMock([]);
    renderWithProviders(<ConnectorsSection kind="MONGODB" />, { mocks: [list([connectorFixture({ env_entry_id: 'staging' })]), entries, mock, pickers, noNumbers, update] as never });
    fireEvent.click(await screen.findByRole('button', { name: 'intel.common.edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('intel.settings.connectors.protectedNote')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('intel.settings.connectors.excluded')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('intel.settings.connectors.collections')).not.toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /connectors\.collectionMode/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'intel.settings.connectors.collectionRule.CUSTOM' }));
    const chosen = await within(dialog).findByLabelText('intel.settings.connectors.collections');
    expect(within(dialog).queryByLabelText('intel.settings.connectors.excluded')).not.toBeInTheDocument();
    fireEvent.mouseDown(chosen);
    fireEvent.click(await screen.findByRole('option', { name: 'pods' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'intel.common.save' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const config = JSON.parse((save.mock.calls[0] as unknown as [{ input: { config: string } }])[0].input.config) as Record<string, unknown>;
    expect(config).toMatchObject({ collection_mode: 'CUSTOM', collections: ['pods'], access_mode: 'READ_ONLY' });
  }, 15_000);

  it('names why a collection is protected', async () => {
    const row = (over: Partial<IntelDatabaseCollection>): IntelDatabaseCollection => ({ __typename: 'IntelDatabaseCollection', name: 'pods', documents: 1, dataBytes: 1, storageBytes: 1, indexBytes: 1, indexes: 1, avgDocumentBytes: 1, permitted: true, protected_reason: null, ...over });
    const rows = [row({}), row({ name: 'drafts', permitted: false }), row({ name: 'payments', permitted: false, protected_reason: 'PAYMENT' }), row({ name: 'odd', permitted: false, protected_reason: 'SOMETHING_NEW' })];
    const storage = { __typename: 'TechDatabaseStorage', collections: 4, views: 0, documents: 4, avgDocumentBytes: 1, dataBytes: 1, storageBytes: 1, indexes: 1, indexBytes: 1, totalBytes: 2 };
    const info = { request: { query: INTEL_DATABASE_INFO, variables: () => true }, result: { data: { intelDatabaseInfo: { __typename: 'IntelDatabaseInfo', connector_id: 'k1', database: 'test', storage, permitted: 1, protected: 1, error: '', collected_at: new Date().toISOString() } } }, maxUsageCount: 5 };
    const table = { request: { query: INTEL_DATABASE_COLLECTIONS, variables: () => true }, result: { data: { intelDatabaseCollectionsTable: { __typename: 'IntelDatabaseCollectionTablePage', rows, total: 4, page: 1, page_size: 10 } } }, maxUsageCount: 5 };
    const { mock } = progressMock([]);
    renderWithProviders(<ConnectorsSection kind="MONGODB" />, { mocks: [list([connectorFixture()]), entries, mock, info, table] as never });
    fireEvent.click(await screen.findByRole('button', { name: 'intel.settings.connectors.db.showCollections' }));
    expect(await screen.findByText('intel.settings.connectors.db.protected.PAYMENT')).toBeInTheDocument();
    expect(screen.getByText('intel.settings.connectors.db.allowed')).toBeInTheDocument();
    expect(screen.getAllByText('intel.settings.connectors.db.notAllowed')).toHaveLength(2);
  });
});

describe('Sync Dashboard', () => {
  const run: IntelSyncRun = { __typename: 'IntelSyncRun', id: 'r1', connector_id: 'k1', connector_name: 'Staging database', kind: 'MONGODB', mode: 'FULL', trigger: 'SCHEDULE', status: 'RUNNING', percent: 42, error: '', log: [], started_at: null, finished_at: null, created_at: new Date().toISOString(), stats: { __typename: 'IntelSyncStats', seen: 1, indexed: 1, unchanged: 0, failed: 0, deleted: 0 } };
  const connectors = { request: { query: INTEL_CONNECTORS }, result: { data: { intelConnectors: [connectorFixture(), connectorFixture({ id: 'k2', name: 'Team Slack', kind: 'SLACK', schedule: 'PAUSED', sync_paused: true })] } }, maxUsageCount: 10 };
  const runs = { request: { query: INTEL_SYNC_RUNS, variables: { limit: 100 } }, result: { data: { intelSyncRuns: [run] } }, maxUsageCount: 10 };

  it('shows the loader on the connector that syncs, its next sync on the others, and each run’s percentage', async () => {
    const { mock } = progressMock([syncProgress()]);
    renderWithProviders(<SyncPage />, { mocks: [connectors, runs, mock] as never });
    expect(await bar()).toHaveAttribute('aria-valuenow', '42');
    expect(screen.getAllByRole('progressbar', { name: /progress\.label/ })).toHaveLength(1);
    expect(screen.getByText('intel.sync.schedule.PAUSED')).toBeInTheDocument();
    expect(await within(await screen.findByRole('table', { name: 'intel.sync.runs' })).findByText('intel.sync.progress.percent:42')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'intel.sync.fullSync' })[0]).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'intel.sync.fullSync' })[1]).toBeEnabled();
  });

  it('asks for the progress again after an action', async () => {
    const { mock, result } = progressMock([]);
    const pause = { request: { query: INTEL_SET_CONNECTOR_PAUSED, variables: { id: 'k1', paused: true } }, result: { data: { intelSetConnectorPaused: connectorFixture({ sync_paused: true, schedule: 'PAUSED' }) } } };
    renderWithProviders(<SyncPage />, { mocks: [connectors, runs, mock, pause] as never });
    await waitFor(() => expect(result).toHaveBeenCalledTimes(1));
    fireEvent.click((await screen.findAllByRole('button', { name: 'intel.sync.pause' }))[0]);
    await waitFor(() => expect(result.mock.calls.length).toBeGreaterThan(1));
  });

  it('reads nothing for somebody who is not an admin, even when a sync ends', async () => {
    boot.value = bootstrap({}, { can_admin: false, level: 'EMPLOYEE' });
    const { mock, result } = progressMock([syncProgress()], []);
    renderWithProviders(<SyncPage />, { mocks: [mock] });
    expect(screen.getByText('intel.common.adminOnly')).toBeInTheDocument();
    await waitFor(() => expect(result.mock.calls.length).toBeGreaterThan(1), { timeout: 5000 });
    expect(screen.getByText('intel.common.adminOnly')).toBeInTheDocument();
  }, 10_000);
});

describe('the start screen', () => {
  const card = (over: Partial<IntelSourceCard> = {}): IntelSourceCard => ({ __typename: 'IntelSourceCard', source: 'MONGODB', state: 'CONNECTED', connectors: 2, indexed: 12, last_sync_at: null, detail: 'documents', ...over });

  it('shows how far a source is, over all its connectors', () => {
    renderWithProviders(<SourceCard card={card()} runs={[syncProgress({ percent: 20 }), syncProgress({ run_id: 'r2', percent: 60 })]} />);
    expect(screen.getByRole('progressbar', { name: 'intel.sync.progress.label:intel.sources.MONGODB' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('intel.states.SYNCING intel.sync.progress.percent:40')).toBeInTheDocument();
  });

  it('does not call a source connected while nothing may be read from it', () => {
    renderWithProviders(<SourceCard card={card({ state: 'SETUP_NEEDED', indexed: 0 })} />);
    expect(screen.getByRole('group', { name: 'intel.sources.MONGODB: intel.states.SETUP_NEEDED. intel.sources.detail.setup' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('puts each sync on its own source, and reads the sources again when it ends', async () => {
    boot.value = bootstrap({ sources: [card(), card({ source: 'SLACK' })] });
    const { mock } = progressMock([syncProgress({ kind: 'SLACK' })], []);
    renderWithProviders(<StartScreen environment="STAGING" onPrompt={vi.fn()} />, { mocks: [mock] });
    expect(await screen.findByRole('progressbar', { name: 'intel.sync.progress.label:intel.sources.SLACK' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'intel.sync.progress.label:intel.sources.MONGODB' })).not.toBeInTheDocument();
    await waitFor(() => expect(boot.refetch).toHaveBeenCalled(), { timeout: 5000 });
  }, 10_000);
});
