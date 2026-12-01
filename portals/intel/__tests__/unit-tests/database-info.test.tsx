import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { IntelConnector, IntelDatabaseCollection, IntelDatabaseIndex, IntelDatabaseInfo } from '@duncit/gql-types';
import { INTEL_DATABASE_COLLECTIONS, INTEL_DATABASE_INDEXES, INTEL_DATABASE_INFO } from '../../src/graphql/database';
import ConnectorCard from '../../src/pages/settings/connectors/ConnectorCard';
import { renderWithProviders } from '../testkit';

vi.mock('@duncit/table', async (importOriginal) => ({ ...(await importOriginal<object>()), DuncitTable: (await import('../table-probe')).TableProbe }));

const KEY = 'intel.settings.connectors.db';
const now = new Date().toISOString();
const done = () => vi.fn(async () => undefined);
const actions = { testing: false, discovering: false, test: done(), toggle: done(), sync: done(), discover: done(), setToolClass: done(), remove: done() };

const connector = (over: Partial<IntelConnector> = {}): IntelConnector => ({
  __typename: 'IntelConnector', id: 'k1', kind: 'MONGODB', name: 'Production database', environment: 'PRODUCTION', env_entry_id: 'production', env_entry_name: 'Duncit database', enabled: true,
  config: '{"database":"","collections":["pods"],"access_mode":"READ_ONLY"}', tools: [], status: 'OK', sync_paused: false, last_sync_at: null, last_success_at: null, last_error: '', indexed_count: 0, schedule: 'ON', next_sync_at: null, setup_needed: '', created_at: now, updated_at: now, ...over,
});

const storage: NonNullable<IntelDatabaseInfo['storage']> = {
  __typename: 'TechDatabaseStorage', collections: 452, views: 0, documents: 3_030_000, avgDocumentBytes: 512, dataBytes: 1024 * 1024 * 1024, storageBytes: 512 * 1024 * 1024, indexes: 1900, indexBytes: 256 * 1024 * 1024, totalBytes: 768 * 1024 * 1024,
};
const info = (over: Partial<IntelDatabaseInfo> = {}): IntelDatabaseInfo => ({ __typename: 'IntelDatabaseInfo', connector_id: 'k1', database: 'test', storage, permitted: 1, protected: 2, error: '', collected_at: now, ...over });
const infoMock = (value: IntelDatabaseInfo) => ({ request: { query: INTEL_DATABASE_INFO, variables: { id: 'k1' } }, result: { data: { intelDatabaseInfo: value } }, maxUsageCount: 5 });

const row = (over: Partial<IntelDatabaseCollection>): IntelDatabaseCollection => ({ __typename: 'IntelDatabaseCollection', name: 'pods', documents: 1200, dataBytes: 2048, storageBytes: 1024, indexBytes: 512, indexes: 3, avgDocumentBytes: 100, permitted: true, protected_reason: null, ...over });
const fetchCollections = vi.fn(() => ({ data: { intelDatabaseCollectionsTable: { __typename: 'IntelDatabaseCollectionTablePage', rows: [row({}), row({ name: 'users', permitted: false })], total: 2, page: 1, page_size: 25 } } }));
const collectionsMock = { request: { query: INTEL_DATABASE_COLLECTIONS, variables: (v: Record<string, unknown>) => v.id === 'k1' }, result: fetchCollections, maxUsageCount: 5 };

const index = (over: Partial<IntelDatabaseIndex>): IntelDatabaseIndex => ({ __typename: 'IntelDatabaseIndex', name: '_id_', fields: ['_id: 1'], unique: false, sparse: false, partial: false, ttl_seconds: null, size_bytes: 4096, ...over });
const indexesMock = (rows: IntelDatabaseIndex[]) => ({ request: { query: INTEL_DATABASE_INDEXES, variables: { id: 'k1', collection: 'pods' } }, result: { data: { intelDatabaseIndexes: rows } } });

const renderCard = (mocks: unknown[], over: Partial<IntelConnector> = {}) =>
  renderWithProviders(<ConnectorCard connector={connector(over)} builtin actions={actions as never} testResult={null} onEdit={vi.fn()} />, { mocks: mocks as never });

async function openIndexes(rows: IntelDatabaseIndex[]) {
  renderCard([infoMock(info()), collectionsMock, indexesMock(rows)]);
  fireEvent.click(await screen.findByRole('button', { name: `${KEY}.showCollections` }));
  const table = await screen.findByRole('table', { name: `${KEY}.table:test` });
  fireEvent.click(await within(table).findByText('pods'));
  return screen.findByRole('dialog');
}

describe('a database card’s numbers', () => {
  it('shows the size on disk, collections, documents, data and indexes', async () => {
    renderCard([infoMock(info())]);
    const group = await screen.findByRole('group', { name: `${KEY}.stats:test` });
    const tile = (key: string) => within(group).getByTestId(`intel-db-${key}`);
    expect(tile('size')).toHaveTextContent('768 MB');
    expect(tile('size')).toHaveTextContent(`${KEY}.sizeHint:512 MB,256 MB`);
    expect(tile('collections')).toHaveTextContent('452');
    expect(tile('collections')).toHaveTextContent(`${KEY}.collectionsHint:1 · ${KEY}.protectedCount:2`);
    expect(tile('documents')).toHaveTextContent((3_030_000).toLocaleString());
    expect(tile('documents')).toHaveTextContent(`${KEY}.documentsHint:512 B`);
    expect(tile('data')).toHaveTextContent('1 GB');
    expect(tile('indexes')).toHaveTextContent((1900).toLocaleString());
    expect(tile('indexes')).toHaveTextContent(`${KEY}.indexesHint:256 MB`);
    expect(screen.getByText(`${KEY}.updated:intel.time.justNow`)).toBeInTheDocument();
  });

  it('asks for nothing on a card that is not a database', () => {
    renderCard([], { kind: 'SLACK', env_entry_id: 'e1' });
    expect(screen.queryByText(`${KEY}.loadFailed`)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `${KEY}.showCollections` })).not.toBeInTheDocument();
  });

  it('says why a database refused, and shows its numbers once it answers', async () => {
    const refused = { ...infoMock(info({ storage: null, error: 'no read access to duncit-lite-staging' })), maxUsageCount: 1 };
    renderCard([refused, infoMock(info())]);
    expect(await screen.findByText(`${KEY}.refused:no read access to duncit-lite-staging`)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `${KEY}.showCollections` })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'intel.common.retry' }));
    expect(await screen.findByTestId('intel-db-size')).toHaveTextContent('768 MB');
    expect(screen.queryByText(/refused/)).not.toBeInTheDocument();
  });

  it('offers a retry when the numbers could not be loaded', async () => {
    renderCard([{ request: { query: INTEL_DATABASE_INFO, variables: { id: 'k1' } }, error: new Error('offline') }, infoMock(info())]);
    expect(await screen.findByText(`${KEY}.loadFailed`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'intel.common.retry' }));
    expect(await screen.findByTestId('intel-db-size')).toBeInTheDocument();
  });

  it('refreshes the numbers on demand', async () => {
    const first = { ...infoMock(info()), maxUsageCount: 1 };
    renderCard([first, infoMock(info({ storage: { ...storage, collections: 460 } }))]);
    expect(await screen.findByTestId('intel-db-collections')).toHaveTextContent('452');
    fireEvent.click(screen.getByRole('button', { name: `${KEY}.refresh` }));
    await waitFor(() => expect(screen.getByTestId('intel-db-collections')).toHaveTextContent('460'));
  });
});

describe('collections and indexes', () => {
  it('lists collections only once opened, with sizes and whether Intel may use each', async () => {
    fetchCollections.mockClear();
    renderCard([infoMock(info()), collectionsMock]);
    const toggle = await screen.findByRole('button', { name: `${KEY}.showCollections` });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(fetchCollections).not.toHaveBeenCalled();
    fireEvent.click(toggle);
    const table = await screen.findByRole('table', { name: `${KEY}.table:test` });
    const pods = (await within(table).findByText('pods')).closest('tr') as HTMLElement;
    expect(within(pods).getByText((1200).toLocaleString())).toBeInTheDocument();
    expect(within(pods).getByText('2 KB')).toBeInTheDocument();
    expect(within(pods).getByText(`${KEY}.allowed`)).toBeInTheDocument();
    const users = within(table).getByText('users').closest('tr') as HTMLElement;
    expect(within(users).getByText(`${KEY}.notAllowed`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `${KEY}.hideCollections` })).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens a collection’s indexes with fields, size and what makes each special', async () => {
    const panel = await openIndexes([
      index({ unique: true }),
      index({ name: 'status_1', fields: ['status: 1', 'created_at: -1'], sparse: true, partial: true }),
      index({ name: 'ttl_0', ttl_seconds: 0 }),
      index({ name: 'ttl_30d', ttl_seconds: 2_592_000 }),
      index({ name: 'ttl_90s', ttl_seconds: 90 }),
    ]);
    expect(within(panel).getByRole('heading', { name: `${KEY}.indexesTitle:pods` })).toBeInTheDocument();
    const items = await within(panel).findAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(items[0]).toHaveTextContent('4 KB');
    expect(items[0]).toHaveTextContent(`${KEY}.unique`);
    expect(items[1]).toHaveTextContent('status: 1, created_at: -1');
    expect(items[1]).toHaveTextContent(`${KEY}.sparse`);
    expect(items[1]).toHaveTextContent(`${KEY}.partial`);
    expect(items[2]).toHaveTextContent(`${KEY}.expiresAtDate`);
    expect(items[3]).toHaveTextContent(`${KEY}.expiresDays:30`);
    expect(items[4]).toHaveTextContent(`${KEY}.expiresSeconds:90`);
    fireEvent.click(within(panel).getByRole('button', { name: 'intel.common.close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says so when a collection has no indexes', async () => {
    const panel = await openIndexes([]);
    expect(await within(panel).findByText(`${KEY}.noIndexes`)).toBeInTheDocument();
  });

  it('shows why indexes could not be read and tries again', async () => {
    const failing = { request: { query: INTEL_DATABASE_INDEXES, variables: { id: 'k1', collection: 'pods' } }, error: new Error('ns does not exist') };
    renderCard([infoMock(info()), collectionsMock, failing, indexesMock([index({ name: 'found_1' })])]);
    fireEvent.click(await screen.findByRole('button', { name: `${KEY}.showCollections` }));
    fireEvent.click(await screen.findByText('pods'));
    const panel = await screen.findByRole('dialog');
    fireEvent.click(await within(panel).findByRole('button', { name: 'intel.common.retry' }));
    expect(await within(panel).findByText('found_1')).toBeInTheDocument();
  });

  it('refreshes the open table together with the numbers', async () => {
    fetchCollections.mockClear();
    renderCard([infoMock(info()), collectionsMock]);
    fireEvent.click(await screen.findByRole('button', { name: `${KEY}.showCollections` }));
    await waitFor(() => expect(fetchCollections).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: `${KEY}.refresh` }));
    await waitFor(() => expect(fetchCollections).toHaveBeenCalledTimes(2));
  });

  it('closes the table again', async () => {
    renderCard([infoMock(info()), collectionsMock]);
    fireEvent.click(await screen.findByRole('button', { name: `${KEY}.showCollections` }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `${KEY}.hideCollections` }));
    await waitFor(() => expect(screen.queryByRole('table')).not.toBeInTheDocument());
  });
});
