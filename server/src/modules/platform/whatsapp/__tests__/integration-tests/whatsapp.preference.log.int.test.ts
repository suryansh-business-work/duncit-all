/** The WhatsApp half of Mail Preferences: the change log by number, and one change in full. */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { WaPreferenceEventModel, WaPreferenceModel } from '../../waPreference.model';
import { whatsappPreferenceLog as log } from '../../whatsapp.preference.log';

const DESTINATION = '919876543210';
const at = (iso: string) => new Date(iso);

const event = (over: Record<string, unknown> = {}) =>
  WaPreferenceEventModel.create({
    destination: DESTINATION,
    category: 'marketing',
    enabled: false,
    source: 'MWEB',
    source_detail: 'mweb.duncit.com',
    trigger: 'SETTINGS',
    created_at: at('2026-11-20T10:00:00.000Z'),
    ...over,
  });

describe('table', () => {
  it('answers each switch with the number, the account behind it, how and why', async () => {
    const asha = await UserModel.create({ auth: { email: 'asha@x.in' }, profile: { first_name: 'Asha', last_name: 'Rao' } });
    const doc = await event({ user_id: asha._id, reason: 'PRIVACY', reason_at: at('2026-11-20T10:05:00.000Z') });
    const page = await log.table();
    expect(page).toMatchObject({ total: 1, page: 1 });
    expect(page.rows).toEqual([
      {
        id: String(doc._id),
        destination: DESTINATION,
        user_id: String(asha._id),
        user_name: 'Asha Rao',
        category: 'marketing',
        enabled: false,
        source: 'MWEB',
        source_detail: 'mweb.duncit.com',
        trigger: 'SETTINGS',
        reason: 'PRIVACY',
        reason_at: '2026-11-20T10:05:00.000Z',
        wording: '',
        wording_version: '',
        created_at: '2026-11-20T10:00:00.000Z',
      },
    ]);
  });

  it('reads what was stored as nothing as empty', async () => {
    await WaPreferenceEventModel.collection.insertOne({
      _id: new Types.ObjectId(),
      destination: DESTINATION,
      user_id: null,
      category: 'marketing',
      enabled: true,
      source: null,
      source_detail: null,
      trigger: null,
      reason: null,
      reason_at: null,
      created_at: null,
    });
    const [row] = (await log.table()).rows;
    expect(row).toMatchObject({ user_id: null, user_name: '', source: '', source_detail: '', trigger: '', reason: '', reason_at: null, created_at: null });
  });

  it('reads a row from before any of this was recorded, and a deleted account, as empty', async () => {
    await WaPreferenceEventModel.collection.insertOne({
      _id: new Types.ObjectId(),
      destination: DESTINATION,
      user_id: new Types.ObjectId(),
      category: 'marketing',
      enabled: true,
      created_at: at('2025-01-01T00:00:00.000Z'),
    });
    const [row] = (await log.table()).rows;
    expect(row).toMatchObject({
      user_name: '',
      source: '',
      source_detail: '',
      trigger: '',
      reason: '',
      reason_at: null,
      enabled: true,
    });
  });

  it('is newest first, searches by number and filters by how and why', async () => {
    await event({ trigger: 'SIGNUP', created_at: at('2026-11-01T00:00:00.000Z') });
    await event({ trigger: 'REPLY_KEYWORD', destination: '911111111111', created_at: at('2026-11-03T00:00:00.000Z') });
    await event({ trigger: 'SETTINGS', reason: 'OTHER', created_at: at('2026-11-02T00:00:00.000Z') });
    const triggers = async (input?: Parameters<typeof log.table>[0]) => (await log.table(input)).rows.map((row) => row.trigger);

    expect(await triggers()).toEqual(['REPLY_KEYWORD', 'SETTINGS', 'SIGNUP']);
    expect(await triggers({ search: '9111111' })).toEqual(['REPLY_KEYWORD']);
    expect(await triggers({ filters: [{ field: 'trigger', op: 'eq', value: 'SIGNUP' }] })).toEqual(['SIGNUP']);
    expect(await triggers({ filters: [{ field: 'reason', op: 'eq', value: 'OTHER' }] })).toEqual(['SETTINGS']);
    expect(await triggers({ sort_by: 'trigger', sort_dir: 'asc', page: 2, page_size: 1 })).toEqual(['SETTINGS']);
  });
});

describe('detail', () => {
  it('is the change, what the number receives today and its whole history, newest first', async () => {
    await WaPreferenceModel.create({ destination: DESTINATION, opted_out: ['marketing'] });
    const first = await event({ trigger: 'SIGNUP', enabled: true, created_at: at('2026-11-01T00:00:00.000Z') });
    const last = await event({ trigger: 'REPLY_KEYWORD', created_at: at('2026-11-02T00:00:00.000Z') });
    await event({ destination: '911111111111' });

    const detail = await log.detail(String(first._id));
    expect(detail?.log).toMatchObject({ id: String(first._id), trigger: 'SIGNUP', enabled: true });
    expect(detail?.history.map((row) => row.id)).toEqual([String(last._id), String(first._id)]);
    expect(detail?.preference).toMatchObject({ destination: DESTINATION, reachable: true });
    expect(detail?.preference.categories.find((row) => row.category === 'marketing')?.enabled).toBe(false);
  });

  it('lists at most 100 changes of one number, and still opens the oldest', async () => {
    const start = at('2026-01-01T00:00:00.000Z').getTime();
    await WaPreferenceEventModel.insertMany(
      Array.from({ length: 101 }, (_, i) => ({
        destination: DESTINATION,
        category: 'marketing',
        enabled: i % 2 === 0,
        created_at: new Date(start + i * 60_000),
      }))
    );
    const [oldest] = await WaPreferenceEventModel.find({}).sort({ created_at: 1 }).limit(1);
    const detail = await log.detail(String(oldest._id));
    expect(detail?.log.id).toBe(String(oldest._id));
    expect(detail?.history).toHaveLength(100);
    expect(detail?.history.some((row) => row.id === String(oldest._id))).toBe(false);
  });

  it.each([
    ['not an id', 'abc'],
    ['empty', ''],
    ['the id of a change that is gone', String(new Types.ObjectId())],
  ])('answers null when it is %s', async (_name, id) => {
    await event();
    await expect(log.detail(id)).resolves.toBeNull();
  });
});
