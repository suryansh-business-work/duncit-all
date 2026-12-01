/**
 * How and why a WhatsApp switch was flipped: the surface and trigger each event
 * keeps, and which opt-outs a reason given afterwards belongs to.
 */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { withEmailSource } from '@modules/content/emailLog/emailLog.service';
import { REASON_WINDOW_MS } from '@modules/content/mailPreference/preferenceChange';
import { WaPreferenceEventModel, WaPreferenceModel } from '../../waPreference.model';
import { whatsappPreferenceService as service } from '../../whatsapp.preference.service';

const DESTINATION = '919876543210';

const member = (over: Record<string, unknown> = {}) =>
  UserModel.create({
    auth: { email: `m${new Types.ObjectId()}@duncit.com`, phone: { extension: '+91', number: '9876543210' } },
    profile: { first_name: 'Asha' },
    ...over,
  });

const events = () => WaPreferenceEventModel.find({}).sort({ created_at: 1, _id: 1 }).lean();

/** An event row of a chosen age: `created_at` is what the reason window reads. */
const eventAged = (ageMs: number, over: Record<string, unknown> = {}) =>
  WaPreferenceEventModel.create({
    destination: DESTINATION,
    category: 'marketing',
    enabled: false,
    created_at: new Date(Date.now() - ageMs),
    ...over,
  });

describe('what a switch is recorded as', () => {
  it('is SETTINGS from the phone it was made on', async () => {
    const asha = await member();
    await withEmailSource({ source: 'NATIVE', detail: 'android' }, () => service.setMine(String(asha._id), 'marketing', false));
    expect(await events()).toEqual([
      expect.objectContaining({
        destination: DESTINATION,
        category: 'marketing',
        enabled: false,
        source: 'NATIVE',
        source_detail: 'android',
        trigger: 'SETTINGS',
        reason: '',
        reason_at: null,
      }),
    ]);
  });

  it('is SIGNUP when the signup form made the choice', async () => {
    const asha = await member();
    await service.setMine(String(asha._id), 'marketing', true, 'SIGNUP');
    expect((await events())[0]).toMatchObject({ trigger: 'SIGNUP', enabled: true });
  });

  it('is SETTINGS_ALL on every row of the switch for everything', async () => {
    const asha = await member();
    await service.setAllMine(String(asha._id), false);
    const rows = await events();
    expect(rows.length).toBeGreaterThan(1);
    expect(new Set(rows.map((row) => row.trigger))).toEqual(new Set(['SETTINGS_ALL']));
  });

  it('is REPLY_KEYWORD from the server for a STOP reply, with no account', async () => {
    await service.applyReplyKeyword(DESTINATION, 'STOP');
    expect((await events())[0]).toMatchObject({
      trigger: 'REPLY_KEYWORD',
      source: 'SERVER',
      source_detail: '',
      user_id: null,
      enabled: false,
    });
  });

  it('refuses a trigger or a reason that is not on the list', async () => {
    await expect(eventAged(0, { trigger: 'HACKED' })).rejects.toThrow(/trigger/);
    await expect(eventAged(0, { reason: 'BORED' })).rejects.toThrow(/reason/);
  });
});

describe('what one number receives now', () => {
  it('is read by number, with no account needed', async () => {
    await WaPreferenceModel.create({ destination: DESTINATION, opted_out: ['marketing'] });
    const sheet = await service.forDestination(DESTINATION);
    expect(sheet).toMatchObject({ destination: DESTINATION, reachable: true });
    expect(sheet.categories.find((row) => row.category === 'marketing')?.enabled).toBe(false);
  });

  it('is everything for a number that never changed anything', async () => {
    const sheet = await service.forDestination('911111111111');
    expect(sheet.updated_at).toBeNull();
    expect(sheet.categories.every((row) => row.enabled)).toBe(true);
  });
});

describe('a reason given afterwards', () => {
  it('lands on every opt-out the number made in the last half hour, with the time it was given', async () => {
    const asha = await member();
    const before = Date.now();
    await service.setAllMine(String(asha._id), false);
    await expect(service.noteReason(String(asha._id), 'TOO_MANY')).resolves.toBe(true);
    for (const row of await events()) {
      expect(row.reason).toBe('TOO_MANY');
      expect(row.reason_at?.getTime()).toBeGreaterThanOrEqual(before);
    }
  });

  it('keeps the first answer: a second one changes nothing and says so', async () => {
    const asha = await member();
    await service.setMine(String(asha._id), 'marketing', false);
    await expect(service.noteReason(String(asha._id), 'PRIVACY')).resolves.toBe(true);
    const first = await events();
    await expect(service.noteReason(String(asha._id), 'OTHER')).resolves.toBe(false);
    expect(await events()).toEqual(first);
  });

  it('goes to a row from before reasons were recorded, which has no reason field at all', async () => {
    const asha = await member();
    await WaPreferenceEventModel.collection.insertOne({
      _id: new Types.ObjectId(),
      destination: DESTINATION,
      user_id: null,
      category: 'marketing',
      enabled: false,
      created_at: new Date(),
    });
    await expect(service.noteReason(String(asha._id), 'NEVER_ASKED')).resolves.toBe(true);
    expect((await events())[0]).toMatchObject({ reason: 'NEVER_ASKED' });
  });

  it('belongs to a change inside the window and to none outside it', async () => {
    const asha = await member();
    const inside = await eventAged(REASON_WINDOW_MS - 60_000);
    const outside = await eventAged(REASON_WINDOW_MS + 60_000);
    await expect(service.noteReason(String(asha._id), 'NOT_RELEVANT')).resolves.toBe(true);
    const reasons = new Map((await events()).map((row) => [String(row._id), row.reason]));
    expect(reasons.get(String(inside._id))).toBe('NOT_RELEVANT');
    expect(reasons.get(String(outside._id))).toBe('');
  });

  it('is refused quietly when there is no opt-out to explain', async () => {
    const asha = await member();
    await eventAged(REASON_WINDOW_MS + 1_000);
    await eventAged(0, { enabled: true });
    await eventAged(0, { destination: '911111111111' });
    await expect(service.noteReason(String(asha._id), 'TOO_MANY')).resolves.toBe(false);
    expect((await events()).map((row) => row.reason)).toEqual(['', '', '']);
  });

  it('needs a number on the account', async () => {
    const nameless = await member({ auth: { email: 'nonumber@duncit.com' } });
    for (const id of [String(nameless._id), String(new Types.ObjectId())]) {
      await expect(service.noteReason(id, 'TOO_MANY')).rejects.toMatchObject({
        message: 'Add your WhatsApp number first',
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
  });
});
