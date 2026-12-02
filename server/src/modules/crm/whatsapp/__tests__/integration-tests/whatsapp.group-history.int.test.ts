import * as gatewayModule from '../../whatsapp.gateway';
import type { WaClient } from '../../whatsapp.client';
import { WaConnectionModel, WaGroupModel } from '../../whatsapp.model';
import { WaGatewayLogModel, WaLeadMessageModel } from '../../whatsapp.model.ops';
import { waMessages } from '../../whatsapp.messages';
import { linkAccount, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';

/** A whole group's messages by its @g.us id: listed from the CRM, and read in from the accounts in the group. */
const GROUP = '120363012345@g.us';
const SECOND = { key: 'second', phone: '919800000002', session: 's2' };
const rows = [
  { id: 'g1', chatId: GROUP, author: '919811112222@c.us', body: 'Morning run?', type: 'chat', timestamp: 1_790_000_100, contact: { pushName: 'Asha' } },
  { id: 'g2', chatId: GROUP, author: '919833334444@c.us', body: 'In', type: 'chat', timestamp: 1_790_000_200 },
  { id: 'g3', chatId: GROUP, fromMe: true, body: 'Mine', type: 'chat', timestamp: 1_790_000_300 },
];
let gw: FakeGateway;
const historyReads = () => gw.calls.filter((call) => call.path.includes('/history?')).map((call) => /\/sessions\/([^/]+)\//.exec(call.path)?.[1]);

beforeEach(async () => {
  gw = await startFakeGateway();
  await WaLeadMessageModel.createIndexes();
  gw.history[GROUP] = rows;
});
afterEach(() => {
  stopFakeGateway();
  jest.restoreAllMocks();
});

describe('waMessages.list with a group id', () => {
  it('lists every sender’s posts in the group, newest first, whatever the scope says', async () => {
    const base = { direction: 'IN', status: 'RECEIVED' };
    await WaLeadMessageModel.create([
      { ...base, phone: '919811112222', chat_jid: GROUP, group_jid: GROUP, text: 'one', sent_at: new Date(1) },
      { ...base, phone: '919833334444', chat_jid: GROUP, group_jid: GROUP, text: 'two', sent_at: new Date(2) },
      { ...base, phone: '919811112222', chat_jid: '919811112222@c.us', text: 'direct', sent_at: new Date(3) },
    ]);
    const page = await waMessages.list('120363012345@G.US', 'DIRECT');
    expect(page).toMatchObject({ total: 2, page: 1 });
    expect(page.items.map((m) => m.text)).toEqual(['two', 'one']);
  });
});

describe('waMessages.sync with a group id', () => {
  it('reads the group from the connected accounts that are in it, and stores the others’ posts once', async () => {
    await linkAccount(SECOND.key, SECOND.phone, SECOND.session);
    await WaGroupModel.create({ group_jid: GROUP, name: 'Runners', accounts: [{ phone: SECOND.phone }, { phone: '' }] });
    expect(await waMessages.sync(GROUP)).toBe(2);
    expect(historyReads()).toEqual([SECOND.session]);
    const stored = await WaLeadMessageModel.find().sort({ sent_at: 1 }).lean();
    expect(stored.map((m) => [m.gateway_message_id, m.group_jid, m.group_name, m.phone])).toEqual([
      ['g1', GROUP, 'Runners', '919811112222'],
      ['g2', GROUP, 'Runners', '919833334444'],
    ]);
    expect(await waMessages.sync(GROUP)).toBe(0);
  });

  it('reads from every connected account when none of them is known to be in the group', async () => {
    await linkAccount(SECOND.key, SECOND.phone, SECOND.session);
    expect(await waMessages.sync(GROUP)).toBe(2);
    expect(historyReads()).toEqual(['s1', SECOND.session]);
    expect(await WaLeadMessageModel.countDocuments({ group_jid: GROUP, group_name: '' })).toBe(2);
  });

  it('reads with a connected account whose number is not known yet', async () => {
    await WaConnectionModel.updateOne({ key: 'default' }, { $set: { phone: null } });
    expect(await waMessages.sync(GROUP)).toBe(2);
    expect(historyReads()).toEqual(['s1']);
  });

  it('keeps what one account read when another fails, and logs the failure', async () => {
    await linkAccount(SECOND.key, SECOND.phone, SECOND.session);
    gw.bySession[SECOND.session] = { failing: ['/history'] };
    expect(await waMessages.sync(GROUP)).toBe(2);
    expect(await WaGatewayLogModel.countDocuments({ source: 'messages' })).toBe(1);
  });

  it('refuses when every account failed, with what the gateway said', async () => {
    gw.failing = ['/history'];
    await expect(waMessages.sync(GROUP)).rejects.toThrow(/boom/);
    expect(await WaGatewayLogModel.countDocuments({ source: 'messages' })).toBe(1);
  });

  it('still says why when the failure has no words', async () => {
    jest.spyOn(gatewayModule, 'gatewayClient').mockResolvedValue({ history: jest.fn().mockRejectedValue(new Error('')) } as unknown as WaClient);
    await expect(waMessages.sync(GROUP)).rejects.toThrow('The group chat could not be read.');
  });

  it('refuses while no account is connected', async () => {
    await WaConnectionModel.updateMany({}, { $set: { status: 'DISCONNECTED' } });
    await expect(waMessages.sync(GROUP)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(historyReads()).toEqual([]);
  });
});
