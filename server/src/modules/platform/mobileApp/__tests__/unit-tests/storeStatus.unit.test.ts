jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn() } } }));
jest.mock('@modules/platform/appBuild/storeRelease.service', () => ({ storeReleases: jest.fn() }));
jest.mock('../../installs/storePresence', () => ({ storePresence: jest.fn() }));
jest.mock('../../mobileApp.state', () => ({ mobileAppState: jest.fn() }));
jest.mock('../../storeChecklist', () => ({ checklistFor: jest.fn() }));
jest.mock('../../mobileApp.model', () => ({ MobileAppAuditModel: { aggregate: jest.fn() } }));

import { storeReleases } from '@modules/platform/appBuild/storeRelease.service';
import { MOBILE_APP_LIST } from '@modules/platform/appBuild/appRegistry';
import { storePresence } from '../../installs/storePresence';
import { MobileAppAuditModel } from '../../mobileApp.model';
import { mobileAppState } from '../../mobileApp.state';
import { checklistFor } from '../../storeChecklist';
import { headlineRow, storeStatusTable } from '../../storeStatus';

type Rows = Parameters<typeof headlineRow>[0];
const row = (status: string, extra: Record<string, unknown> = {}) =>
  ({ version: '1.0', build_number: '1', state: status, status, release_state: 'RELEASED', submitted_at: null, rollout_pct: null, ...extra }) as unknown as Rows[number];

const page = (rows: Rows, extra: Record<string, unknown> = {}) => ({ rows, configured: true, error: '', fetched_at: '2026-12-22T10:00:00.000Z', ...extra });

beforeEach(() => {
  jest.resetAllMocks();
  (MobileAppAuditModel.aggregate as jest.Mock).mockResolvedValue([]);
  (storePresence as jest.Mock).mockResolvedValue({ live_version: '1.0' });
  (mobileAppState as jest.Mock).mockResolvedValue({ availability: 'INDIA' });
  (checklistFor as jest.Mock).mockResolvedValue({ items: [] });
  (storeReleases as jest.Mock).mockResolvedValue(page([]));
});

describe('headlineRow', () => {
  it('shows the release that needs a person before the live one', () => {
    const live = row('LIVE', { version: '1.0' });
    const waiting = row('WAITING', { version: '1.1' });
    expect(headlineRow([live, waiting])).toBe(waiting);
  });

  it('shows the live or testing release when nothing is in flight', () => {
    const old = row('REPLACED');
    const testing = row('TESTING');
    expect(headlineRow([old, testing])).toBe(testing);
    expect(headlineRow([old, row('LIVE')])?.status).toBe('LIVE');
  });

  it('falls back to the newest, and to nothing for an empty store', () => {
    const old = row('REPLACED');
    expect(headlineRow([old, row('REMOVED')])).toBe(old);
    expect(headlineRow([])).toBeUndefined();
  });
});

describe('storeStatusTable', () => {
  it('lists every application on Android and iOS, in registry order, even when a store has nothing', async () => {
    const table = await storeStatusTable();
    expect(table).toHaveLength(MOBILE_APP_LIST.length * 2);
    expect(table.slice(0, 2).map((r) => [r.app, r.platform, r.store])).toEqual([
      [MOBILE_APP_LIST[0].app, 'ANDROID', 'GOOGLE_PLAY'],
      [MOBILE_APP_LIST[0].app, 'IOS', 'APP_STORE'],
    ]);
    expect(table[0]).toMatchObject({ version: '', build_number: '', state: null, store_state: '', rollout_pct: null, last_submit_at: null, blockers: [], warning_count: 0, error: '' });
  });

  it('reads the headline release, the live version, the availability and the blockers', async () => {
    (storeReleases as jest.Mock).mockResolvedValue(
      page([row('LIVE', { version: '1.0' }), row('IN_REVIEW', { version: '1.1', build_number: '7', state: 'IN_REVIEW', release_state: 'IN_REVIEW', rollout_pct: 20 })])
    );
    (checklistFor as jest.Mock).mockResolvedValue({
      items: [
        { key: 'a', status: 'BLOCK', detail: 'No icon.', fix: 'Add one.' },
        { key: 'b', status: 'WARN', detail: 'Careful.' },
        { key: 'c', status: 'PASS', detail: '' },
      ],
    });
    const [first] = await storeStatusTable();
    expect(first).toMatchObject({
      version: '1.1', build_number: '7', state: 'IN_REVIEW', store_state: 'IN_REVIEW', rollout_pct: 20, live_version: '1.0', availability: 'INDIA', warning_count: 1, error: '',
    });
    expect(first.blockers).toEqual([{ key: 'a', status: 'BLOCK', detail: 'No icon.', fix: 'Add one.' }]);
  });

  it('says an empty live version when the store names none', async () => {
    (storePresence as jest.Mock).mockResolvedValue({ live_version: null });
    expect((await storeStatusTable())[0].live_version).toBe('');
  });

  it('reads the live version again only when asked to refresh', async () => {
    await storeStatusTable();
    expect(storePresence).toHaveBeenCalledWith(MOBILE_APP_LIST[0].app, 'ANDROID', false);
    (storePresence as jest.Mock).mockClear();
    await storeStatusTable(true);
    expect(storePresence).toHaveBeenCalledWith(MOBILE_APP_LIST[0].app, 'ANDROID', true);
  });

  it('takes the later of the store\'s submit time and the last release started from the portal', async () => {
    const app = MOBILE_APP_LIST[0].app;
    (MobileAppAuditModel.aggregate as jest.Mock).mockResolvedValue([
      { _id: { app, platform: 'ANDROID' }, at: new Date('2026-12-20T00:00:00.000Z') },
      { _id: { app, platform: 'IOS' }, at: new Date('2026-12-01T00:00:00.000Z') },
    ]);
    (storeReleases as jest.Mock).mockImplementation(async (store: string) =>
      page([row('WAITING', { submitted_at: store === 'APP_STORE' ? '2026-12-10T00:00:00.000Z' : '2026-12-05T00:00:00.000Z' })])
    );
    const table = await storeStatusTable();
    expect(table[0].last_submit_at).toBe('2026-12-20T00:00:00.000Z');
    expect(table[1].last_submit_at).toBe('2026-12-10T00:00:00.000Z');
  });

  it('uses the store\'s submit time when the portal never sent one, and the portal\'s when the store has none', async () => {
    const app = MOBILE_APP_LIST[1].app;
    (MobileAppAuditModel.aggregate as jest.Mock).mockResolvedValue([{ _id: { app, platform: 'IOS' }, at: new Date('2026-12-02T00:00:00.000Z') }]);
    (storeReleases as jest.Mock).mockImplementation(async (_store: string, which: string) =>
      page(which === MOBILE_APP_LIST[0].app ? [row('WAITING', { submitted_at: '2026-12-03T00:00:00.000Z' })] : [row('LIVE')])
    );
    const table = await storeStatusTable();
    expect(table[0].last_submit_at).toBe('2026-12-03T00:00:00.000Z');
    expect(table[3].last_submit_at).toBe('2026-12-02T00:00:00.000Z');
  });

  it('carries the store\'s own error and flags an unconfigured store', async () => {
    (storeReleases as jest.Mock).mockResolvedValue(page([], { configured: false, error: 'Key rejected.' }));
    expect((await storeStatusTable())[0]).toMatchObject({ configured: false, error: 'Key rejected.' });
  });

  it('keeps the row, with the reason, when the pre-flight check cannot be read', async () => {
    (checklistFor as jest.Mock).mockRejectedValue(new Error('ASC down'));
    expect((await storeStatusTable())[0]).toMatchObject({ blockers: [], warning_count: 0, error: 'ASC down' });
    (checklistFor as jest.Mock).mockRejectedValue('plain text');
    expect((await storeStatusTable())[0].error).toBe('plain text');
  });

  it('answers a row whose reads all failed, with why, and carries on with the rest', async () => {
    (storePresence as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    const table = await storeStatusTable();
    expect(table).toHaveLength(MOBILE_APP_LIST.length * 2);
    expect(table[0]).toMatchObject({ app: MOBILE_APP_LIST[0].app, platform: 'ANDROID', configured: false, version: '', error: 'boom', availability: '' });
    expect(table[1].error).toBe('');
  });
});
