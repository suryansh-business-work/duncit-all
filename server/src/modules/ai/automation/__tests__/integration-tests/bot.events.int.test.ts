import { logs } from '@observability/log';
import { BotEventModel, type BotEventDoc, type BotEventType } from '../../bot/bot.model';
import { botEventsTable, recordBotEvent, toBotEventRow } from '../../bot/bot.events';

const chat = { provider: 'OPENWA' as const, account_key: 'acc1', contact_key: '919876543210' };

describe('recordBotEvent', () => {
  it('stores the event with the text cut to 300 and the detail to 500 characters', async () => {
    await recordBotEvent({
      ...chat,
      type: 'ROUTED',
      reason: 'STARTED',
      flow_id: 'f1',
      flow_name: 'Support',
      run_id: 'r1',
      text: 'a'.repeat(400),
      detail: 'b'.repeat(700),
    });

    const rows = await BotEventModel.find().lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(
      expect.objectContaining({ ...chat, type: 'ROUTED', reason: 'STARTED', flow_id: 'f1', flow_name: 'Support', run_id: 'r1' })
    );
    expect(rows[0].text).toBe('a'.repeat(300));
    expect(rows[0].detail).toBe('b'.repeat(500));
    expect(rows[0].created_at).toBeInstanceOf(Date);
  });

  it('stores empty text and detail when none are given', async () => {
    await recordBotEvent({ ...chat, type: 'TAKEOVER' });
    const row = await BotEventModel.findOne().lean();
    expect(row?.text).toBe('');
    expect(row?.detail).toBe('');
    expect(row?.reason).toBe('');
  });

  it('never throws when the row cannot be stored, and logs the failure instead', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);

    await expect(recordBotEvent({ ...chat, type: 'NOT_A_TYPE' as BotEventType })).resolves.toBeUndefined();

    expect(await BotEventModel.countDocuments()).toBe(0);
    expect(warn).toHaveBeenCalledWith('whatsapp-bot', 'event', expect.objectContaining({ type: 'NOT_A_TYPE', provider: 'OPENWA' }));
    warn.mockRestore();
  });
});

describe('botEventsTable', () => {
  it("lists only the provider's events, newest first, as rows", async () => {
    const older = new Date('2026-11-01T10:00:00.000Z');
    const newer = new Date('2026-11-02T10:00:00.000Z');
    await BotEventModel.collection.insertMany([
      { ...chat, type: 'IGNORED', reason: 'TEST_MODE', flow_id: '', flow_name: '', run_id: '', text: 'hi', detail: '', created_at: older },
      { ...chat, type: 'ROUTED', reason: 'STARTED', flow_id: 'f1', flow_name: 'Sales', run_id: 'r1', text: 'price', detail: '', created_at: newer },
      { ...chat, provider: 'AISENSY', type: 'SENT', reason: '', flow_id: '', flow_name: '', run_id: '', text: '', detail: '', created_at: newer },
    ]);

    const result = await botEventsTable('OPENWA');

    expect(result.total).toBe(2);
    expect(result.page).toBe(1);
    expect(result.rows.map((row) => row.type)).toEqual(['ROUTED', 'IGNORED']);
    expect(result.rows[0]).toEqual({
      id: expect.any(String),
      provider: 'OPENWA',
      account_key: 'acc1',
      contact_key: '919876543210',
      type: 'ROUTED',
      reason: 'STARTED',
      flow_id: 'f1',
      flow_name: 'Sales',
      run_id: 'r1',
      text: 'price',
      detail: '',
      created_at: newer.toISOString(),
    });
  });

  it('searches and filters through the shared table query', async () => {
    await recordBotEvent({ ...chat, type: 'IGNORED', reason: 'TAKEN_OVER', text: 'call me later' });
    await recordBotEvent({ ...chat, type: 'IGNORED', reason: 'TEST_MODE', text: 'hello there' });
    await recordBotEvent({ ...chat, account_key: 'acc2', type: 'IGNORED', reason: 'TEST_MODE', text: 'hello again' });

    const searched = await botEventsTable('OPENWA', { search: 'later' });
    expect(searched.rows.map((row) => row.reason)).toEqual(['TAKEN_OVER']);

    const filtered = await botEventsTable('OPENWA', { filters: [{ field: 'account_key', op: 'eq', value: 'acc2' }] });
    expect(filtered.rows.map((row) => row.text)).toEqual(['hello again']);

    const paged = await botEventsTable('OPENWA', { page: 2, page_size: 2 });
    expect(paged).toEqual(expect.objectContaining({ total: 3, page: 2, page_size: 2 }));
    expect(paged.rows).toHaveLength(1);
  });
});

describe('toBotEventRow', () => {
  it('turns the stored id and date into strings', async () => {
    const created = new Date('2026-12-01T00:00:00.000Z');
    await BotEventModel.collection.insertOne({ ...chat, type: 'RELEASED', reason: '', flow_id: '', flow_name: '', run_id: '', text: '', detail: '', created_at: created });
    const doc = await BotEventModel.findOne().lean<BotEventDoc>();
    if (!doc) throw new Error('The event was not stored');
    const row = toBotEventRow(doc);
    expect(row.id).toBe(String(doc._id));
    expect(row.created_at).toBe('2026-12-01T00:00:00.000Z');
    expect(row.type).toBe('RELEASED');
  });
});
