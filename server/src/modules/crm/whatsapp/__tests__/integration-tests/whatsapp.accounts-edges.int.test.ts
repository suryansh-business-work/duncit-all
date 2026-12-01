import { Types } from 'mongoose';
import { linkAccount, sends, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { waAccounts } from '../../whatsapp.accounts';
import { runBroadcastTick, runMessageTick, waBroadcasts } from '../../whatsapp.broadcast';
import { extractAll, resolveHiddenNumbers } from '../../whatsapp.extract';
import { syncNewMessages } from '../../whatsapp.ingest';
import { toContact } from '../../whatsapp.map';
import { waMessages } from '../../whatsapp.messages';
import { WaConnectionModel, WaContactModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaGatewayLogModel, WaLeadMessageModel, WaSafetyModel } from '../../whatsapp.model.ops';
import { waSafety } from '../../whatsapp.safety';
import { whatsappService } from '../../whatsapp.service';

/** Linked accounts at their edges: a number not known yet, nothing connected, and a gateway that half answers. */
jest.setTimeout(30_000);
let gw: FakeGateway;
const PHONE = '919800000001';
const me = { id: new Types.ObjectId().toString(), name: 'Agent' };
const noNumber = () => WaConnectionModel.updateOne({ key: 'default' }, { $set: { phone: null } });
const nothingConnected = () => WaConnectionModel.updateOne({ key: 'default' }, { $set: { status: 'DISCONNECTED' } });

beforeEach(async () => {
  gw = await startFakeGateway();
});
afterEach(() => {
  stopFakeGateway();
  delete process.env.OPENWA_API_MASTER_KEY;
});

describe('a session on the gateway', () => {
  it('is found when the gateway says it exists already', async () => {
    gw.sessionList = [];
    gw.refusing['POST https://wa.test/api/sessions'] = { status: 409, message: 'Session name already exists' };
    const list = gw.sessionList;
    const real = global.fetch;
    global.fetch = jest.fn(async (url: unknown, init?: RequestInit) => {
      const answer = await real(String(url), init);
      if (init?.method === 'POST' && String(url).endsWith('/api/sessions')) list.push({ id: 's9', name: 'duncit-crm' });
      return answer;
    }) as typeof fetch;
    expect((await whatsappService.connect()).session_id).toBe('s9');
  });

  it('is not guessed when the gateway neither creates nor lists it', async () => {
    gw.sessionList = [];
    const real = global.fetch;
    global.fetch = jest.fn(async (url: unknown, init?: RequestInit) =>
      String(url).endsWith('/api/sessions') ? new Response('{}', { status: 200 }) : real(String(url), init)
    ) as typeof fetch;
    await expect(whatsappService.connect()).rejects.toThrow('Could not resolve the WhatsApp session from the gateway.');
  });

  it('is not started when it could not be created', async () => {
    gw.sessionList = [];
    gw.refusing['POST https://wa.test/api/sessions'] = { status: 500, message: 'disk full' };
    await expect(whatsappService.connect()).rejects.toThrow('disk full');
  });

  it('starts again even when stopping it failed', async () => {
    gw.refusing['/stop'] = { status: 502, message: 'stuck' };
    expect((await whatsappService.connect({ restart: true })).status).toBe('CONNECTING');
    expect((await whatsappService.disconnect()).status).toBe('DISCONNECTED');
  });

  it('is linked with the master key when a new key could not be minted', async () => {
    process.env.OPENWA_API_MASTER_KEY = 'master-0123456789abcdef0123456789abcdef';
    gw.refusing['/auth/validate'] = { status: 401, message: 'Invalid API key' };
    gw.refusing['/auth/api-keys'] = { status: 500, message: 'keys off' };
    expect((await whatsappService.connect()).status).toBe('CONNECTING');
  });
});

describe('an account whose number is not known yet', () => {
  beforeEach(noNumber);

  it('reads, sends and counts without one', async () => {
    const now = Math.floor(Date.now() / 1000);
    gw.groups = [{ id: 'g@g.us', name: 'Runners', participants: [] }];
    gw.history = { 'g@g.us': [{ id: 'h1', author: `${PHONE}@c.us`, body: 'Hi all', type: 'text', timestamp: now }] };
    gw.messages = [{ waMessageId: 'm1', chatId: `${PHONE}@c.us`, direction: 'incoming', body: 'One', type: 'text', timestamp: now }];
    await extractAll({ readMessages: true });
    expect(await syncNewMessages()).toBe(1);
    gw.history[`${PHONE}@c.us`] = [{ id: 'h2', from: `${PHONE}@c.us`, body: 'Two', type: 'text', timestamp: now }];
    expect(await waMessages.sync(PHONE)).toBe(1);
    const sent = await waMessages.send({ phone: PHONE, kind: 'TEXT', text: 'Hello' }, me);
    expect(sent).toMatchObject({ status: 'SENT', account_phone: null });
    expect(await WaLeadMessageModel.countDocuments({ account_phone: null })).toBe(4);
    expect(await waSafety.get()).toMatchObject({ account_id: 'default', account_phone: null, sent_today: 1 });
  });

  it('is still reported when it is lost', async () => {
    await WaSafetyModel.create({ connection_key: 'default', last_status: 'CONNECTED' });
    gw.session = { status: 'failed', engineLoaded: true };
    await runMessageTick();
    expect(await WaGatewayLogModel.findOne({ code: 'SESSION_LOST' }).lean()).toMatchObject({ detail: '' });
  });

  it('can be logged out', async () => {
    await waAccounts.logout(null, me);
    expect(await WaGatewayLogModel.findOne({ code: 'ACCOUNT_LOGGED_OUT' }).lean()).toMatchObject({ detail: '', resolved_by_name: 'Agent' });
  });
});

describe('with nothing connected', () => {
  beforeEach(nothingConnected);

  it('a chat is still asked of the first account, so its failure is told', async () => {
    gw.failing = ['/history?'];
    await expect(waMessages.sync(PHONE)).rejects.toThrow('boom');
    expect(gw.calls[0].path).toContain('/sessions/s1/');
  });

  it('a hidden number is still asked of the first account', async () => {
    await WaContactModel.collection.insertOne({ connection_key: 'default', contact_jid: 'x@lid', number_hidden: true } as never);
    gw.phones = { 'x@lid': PHONE };
    expect(await resolveHiddenNumbers()).toBe(1);
    expect(await WaContactModel.findOne().lean()).toMatchObject({ phone: PHONE, number_hidden: false });
  });
});

describe('two bulk sends of one account', () => {
  it('take turns: only the older one sends', async () => {
    await WaSafetyModel.create({ connection_key: 'default', send_from: '00:00', send_until: '23:59', cooldown_days: 0 });
    await WaUserLeadModel.create({ phone: PHONE, number_status: 'ON_WHATSAPP' });
    const send = { selection: { all_matching: true, query: {} }, kind: 'TEXT', text: 'Hi', start: true, account_id: 'default' };
    await waBroadcasts.create({ ...send, name: 'Older' }, me);
    await waBroadcasts.create({ ...send, name: 'Newer' }, me);
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(1);
    const { items } = await waBroadcasts.list({ sort_by: 'created_at', sort_dir: 'asc' });
    expect(items.map((b) => [b.name, b.sent])).toEqual([['Older', 1], ['Newer', 0]]);
  });
});

describe('a name two accounts see', () => {
  it('keeps the one saved in an address book over a profile name, and a newer saved one over both', async () => {
    await linkAccount('a1', '919811112222', 's2');
    gw.contacts = [{ id: `${PHONE}@c.us`, name: 'Asha Verma', isMyContact: true }];
    gw.bySession.s2 = { groups: [], contacts: [{ id: `${PHONE}@c.us`, pushname: 'A.' }] };
    await extractAll();
    const stored = () => WaContactModel.findOne({ phone: PHONE }).lean();
    expect(await stored()).toMatchObject({ name: 'Asha Verma', display_name: 'Asha Verma', push_name: 'A.' });
    gw.bySession.s2 = { groups: [], contacts: [{ id: `${PHONE}@c.us`, name: 'Asha (Runners)', isMyContact: true }] };
    await extractAll({ account: 'a1' });
    expect(await stored()).toMatchObject({ name: 'Asha (Runners)', display_name: 'Asha (Runners)' });
  });

  it('shows the accounts of a row, leaving out one that lost its number', () => {
    expect(toContact({ contact_jid: 'x', accounts: [{ phone: PHONE }, { phone: null }] } as never).accounts).toEqual([PHONE]);
  });
});
