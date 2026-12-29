import { effectiveRoleKeys } from '@modules/access/user/effective-roles';
import { hasPortalAccess } from '@modules/portals/portal.gate';
import { logs } from '@observability/log';
import type { AuthUser } from '@context';
import type { UserCaller } from '@utils/execute-as-user';
import { runProvider } from '../../globalSearch.run';
import { providersFor, searchEverywhere } from '../../globalSearch.service';
import type { SearchProvider } from '../../globalSearch.types';

jest.mock('../../globalSearch.registry', () => ({
  SEARCH_PROVIDERS: [
    { key: 'crm.lead', portal: 'crm', entityKey: 'lead', entityLabel: 'Lead', table: 'leadsTable', select: 'id', title: () => 'x', path: () => '/x' },
    { key: 'crm.lead2', portal: 'crm', entityKey: 'lead2', entityLabel: 'Lead 2', table: 'leadsTable', select: 'id', title: () => 'x', path: () => '/x' },
    { key: 'finance.invoice', portal: 'finance', entityKey: 'invoice', entityLabel: 'Invoice', table: 'invoicesTable', select: 'id', title: () => 'x', path: () => '/x' },
    { key: 'ghost.thing', portal: 'ghost', entityKey: 'thing', entityLabel: 'Thing', table: 'thingsTable', select: 'id', title: () => 'x', path: () => '/x' },
  ],
}));
jest.mock('@modules/access/user/effective-roles', () => ({ effectiveRoleKeys: jest.fn() }));
jest.mock('@modules/portals/portal.gate', () => ({ hasPortalAccess: jest.fn() }));
jest.mock('../../globalSearch.run', () => ({ runProvider: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

const roles = effectiveRoleKeys as jest.Mock;
const gate = hasPortalAccess as jest.Mock;
const run = runProvider as jest.Mock;
const user = { id: 'u1' } as AuthUser;
const caller = {} as UserCaller;
const hit = (provider: string, portal: string) => ({ id: '1', provider, portal, title: 'T', subtitle: null, path: '/p/1' });

beforeEach(() => {
  roles.mockResolvedValue(['CRM_AGENT']);
  gate.mockImplementation((portal: string) => portal !== 'finance');
});

describe('providersFor', () => {
  it('keeps only providers whose console the roles open', () => {
    expect(providersFor(['R'], {}).map((p) => p.key)).toEqual(['crm.lead', 'ghost.thing']);
    expect(gate).toHaveBeenCalledWith('crm', ['R']);
  });

  it('reads a table shared by two providers once, the first answering for it', () => {
    expect(providersFor(['R'], {}).filter((p) => p.table === 'leadsTable').map((p) => p.key)).toEqual(['crm.lead']);
  });

  it('narrows by console and by provider key, treating empty lists as no filter', () => {
    gate.mockReturnValue(true);
    expect(providersFor(['R'], { portals: ['finance'] }).map((p) => p.key)).toEqual(['finance.invoice']);
    expect(providersFor(['R'], { providers: ['finance.invoice', 'crm.lead2'] }).map((p) => p.key)).toEqual(['crm.lead2', 'finance.invoice']);
    expect(providersFor(['R'], { portals: [], providers: [] }).map((p) => p.key)).toEqual(['crm.lead', 'finance.invoice', 'ghost.thing']);
    expect(providersFor(['R'], { portals: null, providers: null })).toHaveLength(3);
  });
});

describe('searchEverywhere', () => {
  const request = { caller, user, text: 'asha', perGroup: 5 };

  it('reads roles fresh from the database, not the token, and runs every allowed provider', async () => {
    run.mockImplementation(async (_c, provider: SearchProvider) => ({ kind: 'ok', provider, hits: [hit(provider.key, provider.portal)], total: 9 }));
    const out = await searchEverywhere(request);
    expect(roles).toHaveBeenCalledWith('u1');
    expect(run).toHaveBeenCalledTimes(2);
    expect(out.searched).toBe(2);
    expect(out.text).toBe('asha');
    expect(out.groups.map((g) => g.provider)).toEqual(['crm.lead', 'ghost.thing']);
  });

  it('adds the console name and the full url (console address without trailing slash plus path) to each hit', async () => {
    run.mockImplementation(async (_c, provider: SearchProvider) => ({ kind: 'ok', provider, hits: [hit(provider.key, provider.portal)], total: 9 }));
    const out = await searchEverywhere(request);
    const crm = out.groups[0];
    expect(crm).toMatchObject({ portal: 'crm', portal_name: 'CRM', entity_key: 'lead', entity_label: 'Lead', total: 9 });
    expect(crm?.hits[0]?.url).toBe('https://crm.duncit.com/p/1');
    // A console missing from the registry keeps its key as the name and opens relative to the current host.
    const ghost = out.groups[1];
    expect(ghost).toMatchObject({ portal_name: 'ghost' });
    expect(ghost?.hits[0]?.url).toBe('/p/1');
  });

  it('opens results on the staging consoles when the server is staging', async () => {
    const before = process.env.APP_ENV;
    process.env.APP_ENV = 'staging';
    try {
      run.mockImplementation(async (_c, provider: SearchProvider) => ({ kind: 'ok', provider, hits: [hit(provider.key, provider.portal)], total: 9 }));
      expect((await searchEverywhere(request)).groups[0]?.hits[0]?.url).toBe('https://staging.crm.duncit.com/p/1');
    } finally {
      if (before === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = before;
    }
  });

  it('lists only groups that have hits and counts skipped and failed kinds', async () => {
    run.mockImplementation(async (_c, provider: SearchProvider) =>
      provider.key === 'crm.lead' ? { kind: 'skipped', provider } : { kind: 'failed', provider, reason: 'TIMEOUT' }
    );
    const out = await searchEverywhere(request);
    expect(out).toMatchObject({ groups: [], searched: 2, skipped: 1, failed: 1 });
  });

  it('drops a provider that answered with no hits', async () => {
    run.mockImplementation(async (_c, provider: SearchProvider) => ({ kind: 'ok', provider, hits: [], total: 0 }));
    expect((await searchEverywhere(request)).groups).toEqual([]);
  });

  it('logs only counts and the user id, never the text that was typed', async () => {
    run.mockImplementation(async (_c, provider: SearchProvider) => ({ kind: 'ok', provider, hits: [], total: 0 }));
    await searchEverywhere({ ...request, text: 'priya@example.com' });
    const logged = JSON.stringify((logs.server.info as jest.Mock).mock.calls);
    expect(logged).not.toContain('priya@example.com');
    expect(logged).toContain('"chars":17');
  });
});
