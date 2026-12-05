import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { waLeadsResolvers } from '../../whatsapp.resolver';
import { whatsappService } from '../../whatsapp.service';
import { waAccounts } from '../../whatsapp.accounts';
import { waEngineOptions } from '../../whatsapp.engines';
import { whatsappData } from '../../whatsapp.data';
import { actor } from '../../whatsapp.ops.resolver';

jest.mock('../../whatsapp.service', () => ({
  whatsappService: { getConnection: jest.fn(), qr: jest.fn(), connect: jest.fn(), disconnect: jest.fn() },
}));
jest.mock('../../whatsapp.accounts', () => ({
  waAccounts: { list: jest.fn(), refresh: jest.fn(), add: jest.fn(), pairingCode: jest.fn(), logout: jest.fn(), cancelLinking: jest.fn() },
}));
jest.mock('../../whatsapp.engines', () => ({ waEngineOptions: jest.fn() }));
jest.mock('../../whatsapp.data', () => ({ whatsappData: { sync: jest.fn() } }));
jest.mock('../../whatsapp.excel', () => ({ buildLeadsWorkbook: jest.fn(), parseLeadsWorkbook: jest.fn() }));
jest.mock('../../whatsapp.users', () => ({ matchedUserForPhone: jest.fn() }));
jest.mock('../../whatsapp.ops.resolver', () => ({ actor: jest.fn() }));

/**
 * Who may link a WhatsApp number and read the linked ones. The Agents console
 * runs its WhatsApp bots on the CRM's numbers, so AGENTS_MANAGER may now do
 * both; Communications keeps read-only access; everything else on the page
 * stays the CRM's.
 */

type Resolver = (parent: unknown, args: Record<string, unknown>, ctx: GraphQLContext) => Promise<unknown>;
const Q = waLeadsResolvers.Query as unknown as Record<string, Resolver>;
const M = waLeadsResolvers.Mutation as unknown as Record<string, Resolver>;

const ctxFor = (role: string) => makeContext({ id: `u-${role}`, email: `${role.toLowerCase()}@duncit.com`, roles: [role] });

const CONN = {
  key: 'acc-2',
  base_url: 'http://gateway',
  session_id: 's2',
  api_key: 'secret',
  status: 'CONNECTED',
  phone: '919800000001',
  push_name: 'Duncit Sales',
  engine: 'WEBJS',
  last_error: null,
  connected_at: new Date('2026-12-01T00:00:00.000Z'),
};
const SENDER = { id: 'u-AGENTS_MANAGER', name: 'Agent' };

beforeEach(() => {
  (waAccounts.list as jest.Mock).mockResolvedValue([CONN]);
  (waAccounts.refresh as jest.Mock).mockResolvedValue(CONN);
  (waAccounts.add as jest.Mock).mockResolvedValue(CONN);
  (waAccounts.pairingCode as jest.Mock).mockResolvedValue('ABCD-1234');
  (waAccounts.logout as jest.Mock).mockResolvedValue({ ...CONN, status: 'DISCONNECTED', phone: null });
  (waAccounts.cancelLinking as jest.Mock).mockResolvedValue(true);
  (whatsappService.getConnection as jest.Mock).mockResolvedValue(CONN);
  (whatsappService.qr as jest.Mock).mockResolvedValue({ qr: 'data:image/png;base64,x' });
  (whatsappService.connect as jest.Mock).mockResolvedValue(CONN);
  (whatsappService.disconnect as jest.Mock).mockResolvedValue(CONN);
  (waEngineOptions as jest.Mock).mockReturnValue([{ engine: 'WEBJS' }]);
  (actor as jest.Mock).mockResolvedValue(SENDER);
});

/** Each linking operation, called with `ctx`, and what it hands its service. */
const READ_OPS: Array<[string, (ctx: GraphQLContext) => Promise<unknown>]> = [
  ['waAccounts', (ctx) => Q.waAccounts({}, { refresh: true }, ctx)],
  ['waEngines', (ctx) => Q.waEngines({}, {}, ctx)],
];
/** CRM's own: one number's raw connection (CRM and Communications read it) and logging a number out (CRM only). */
const CONNECTION = (ctx: GraphQLContext) => Q.waConnection({}, { account_id: 'acc-2' }, ctx);
const LOGOUT = (ctx: GraphQLContext) => M.waLogout({}, { account_id: 'acc-2' }, ctx);
const LINK_OPS: Array<[string, (ctx: GraphQLContext) => Promise<unknown>]> = [
  ['waStatus', (ctx) => Q.waStatus({}, { account_id: 'acc-2' }, ctx)],
  ['waQr', (ctx) => Q.waQr({}, { account_id: 'acc-2' }, ctx)],
  ['waAddAccount', (ctx) => M.waAddAccount({}, { engine: 'BAILEYS' }, ctx)],
  ['waConnect', (ctx) => M.waConnect({}, { account_id: 'acc-2', restart: true }, ctx)],
  ['waPairingCode', (ctx) => M.waPairingCode({}, { account_id: 'acc-2', phone: '919811112222' }, ctx)],
  ['waDisconnect', (ctx) => M.waDisconnect({}, { account_id: 'acc-2' }, ctx)],
  ['waCancelLinking', (ctx) => M.waCancelLinking({}, { account_id: 'acc-2' }, ctx)],
];

const denied = expect.objectContaining({ message: 'Access Denied', extensions: expect.objectContaining({ code: 'FORBIDDEN' }) });

describe('AGENTS_MANAGER on the linked numbers', () => {
  const agents = ctxFor('AGENTS_MANAGER');

  it('reads the linked numbers and the engines, without the gateway key', async () => {
    const list = (await Q.waAccounts({}, { refresh: true }, agents)) as Array<Record<string, unknown>>;
    expect(waAccounts.list).toHaveBeenCalledWith({ refresh: true });
    expect(list).toEqual([
      {
        id: 'acc-2',
        base_url: 'http://gateway',
        session_id: 's2',
        has_api_key: true,
        status: 'CONNECTED',
        phone: '919800000001',
        name: 'Duncit Sales',
        is_linked: true,
        engine: 'WEBJS',
        last_error: null,
        connected_at: '2026-12-01T00:00:00.000Z',
      },
    ]);
    expect(JSON.stringify(list)).not.toContain('secret');
    await expect(Q.waEngines({}, {}, agents)).resolves.toEqual([{ engine: 'WEBJS' }]);
  });

  it('links, checks, pairs and disconnects a number, as the signed-in person where it is recorded', async () => {
    await expect(Q.waStatus({}, { account_id: 'acc-2' }, agents)).resolves.toMatchObject({ id: 'acc-2' });
    expect(waAccounts.refresh).toHaveBeenCalledWith('acc-2');
    await expect(Q.waQr({}, { account_id: 'acc-2' }, agents)).resolves.toEqual({ qr: 'data:image/png;base64,x' });
    expect(whatsappService.qr).toHaveBeenCalledWith('acc-2');
    await M.waAddAccount({}, { engine: 'BAILEYS' }, agents);
    expect(actor).toHaveBeenCalledWith(expect.objectContaining({ id: 'u-AGENTS_MANAGER', roles: ['AGENTS_MANAGER'] }));
    expect(waAccounts.add).toHaveBeenCalledWith(SENDER, 'BAILEYS');
    await M.waConnect({}, { account_id: 'acc-2', restart: true }, agents);
    expect(whatsappService.connect).toHaveBeenCalledWith({ restart: true, account: 'acc-2' });
    await expect(M.waPairingCode({}, { account_id: 'acc-2', phone: '919811112222' }, agents)).resolves.toBe('ABCD-1234');
    expect(waAccounts.pairingCode).toHaveBeenCalledWith('acc-2', '919811112222');
    await M.waDisconnect({}, { account_id: 'acc-2' }, agents);
    expect(whatsappService.disconnect).toHaveBeenCalledWith('acc-2');
    await expect(M.waCancelLinking({}, { account_id: 'acc-2' }, agents)).resolves.toBe(true);
    expect(waAccounts.cancelLinking).toHaveBeenCalledWith('acc-2');
  });

  it('is still refused the rest of the CRM’s WhatsApp page: syncing, one raw connection, and logging a number out', async () => {
    await expect(M.waRefresh({}, {}, agents)).rejects.toEqual(denied);
    await expect(CONNECTION(agents)).rejects.toEqual(denied);
    await expect(LOGOUT(agents)).rejects.toEqual(denied);
    expect(whatsappData.sync).not.toHaveBeenCalled();
    expect(whatsappService.getConnection).not.toHaveBeenCalled();
    expect(waAccounts.logout).not.toHaveBeenCalled();
  });
});

describe('the other roles', () => {
  it.each(['SUPER_ADMIN', 'CRM_MANAGER'])('%s may still read, link and log a number out', async (role) => {
    for (const [, call] of [...READ_OPS, ...LINK_OPS]) await expect(call(ctxFor(role))).resolves.toBeDefined();
    await expect(CONNECTION(ctxFor(role))).resolves.toMatchObject({ id: 'acc-2', is_linked: true });
    await expect(LOGOUT(ctxFor(role))).resolves.toMatchObject({ status: 'DISCONNECTED', is_linked: false });
    expect(waAccounts.logout).toHaveBeenCalledWith('acc-2', SENDER);
  });

  it('COMMUNICATIONS_MANAGER reads the linked numbers but may not link one', async () => {
    const comms = ctxFor('COMMUNICATIONS_MANAGER');
    for (const [, call] of READ_OPS) await expect(call(comms)).resolves.toBeDefined();
    await expect(CONNECTION(comms)).resolves.toMatchObject({ id: 'acc-2' });
    for (const [, call] of LINK_OPS) await expect(call(comms)).rejects.toEqual(denied);
    await expect(LOGOUT(comms)).rejects.toEqual(denied);
  });

  it.each(['AI_MANAGER', 'USER'])('%s is refused every linking operation before any service runs', async (role) => {
    for (const call of [...[...READ_OPS, ...LINK_OPS].map(([, each]) => each), CONNECTION, LOGOUT]) {
      await expect(call(ctxFor(role))).rejects.toEqual(denied);
    }
    expect(waAccounts.list).not.toHaveBeenCalled();
    expect(waAccounts.add).not.toHaveBeenCalled();
    expect(whatsappService.connect).not.toHaveBeenCalled();
    expect(waAccounts.logout).not.toHaveBeenCalled();
  });

  it('refuses someone not signed in', async () => {
    await expect(Q.waAccounts({}, {}, makeContext(null))).rejects.toThrow();
    await expect(M.waConnect({}, { account_id: 'acc-2' }, makeContext(null))).rejects.toThrow();
  });
});
