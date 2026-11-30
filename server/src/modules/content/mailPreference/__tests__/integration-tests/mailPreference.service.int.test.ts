/**
 * Email preferences against a real database: what a switch writes to the sheet
 * and to the change log — the surface, the trigger and the message behind it —
 * and which opt-outs a reason given afterwards belongs to.
 */
const sendUnsubscribeConfirmationEmail = jest.fn();
jest.mock('@services/email/email.service', () => ({
  sendUnsubscribeConfirmationEmail: (opts: { to: string }) => sendUnsubscribeConfirmationEmail(opts),
}));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { withEmailSource } from '@modules/content/emailLog/emailLog.service';
import { OPTIONAL_MAIL_CATEGORIES } from '../../mailPreference.categories';
import { MailPreferenceEventModel, MailPreferenceModel } from '../../mailPreference.model';
import { mailPreferenceService as service } from '../../mailPreference.service';
import { REASON_WINDOW_MS } from '../../preferenceChange';

const EMAIL = 'asha@x.in';

/** The confirmation is fired and forgotten; this lets a started one finish. */
const settle = async () => {
  for (let tick = 0; tick < 5; tick += 1) await new Promise((resolve) => setImmediate(resolve));
};

const events = () => MailPreferenceEventModel.find({}).sort({ created_at: 1, _id: 1 }).lean();
const optedOut = async () => (await MailPreferenceModel.findOne({ email: EMAIL }).lean())?.opted_out ?? [];

/** An event row of a chosen age: `created_at` is what the reason window reads. */
const eventAged = (ageMs: number, over: Record<string, unknown> = {}) =>
  MailPreferenceEventModel.create({
    email: EMAIL,
    category: 'marketing',
    enabled: false,
    trigger: 'SETTINGS',
    created_at: new Date(Date.now() - ageMs),
    ...over,
  });

beforeEach(() => sendUnsubscribeConfirmationEmail.mockResolvedValue({ skipped: false }));
afterEach(async () => {
  await settle();
  jest.restoreAllMocks();
});

describe('recording one switch', () => {
  it('needs to know nothing of how it came about', async () => {
    const sheet = await service.apply(EMAIL, ['marketing'], true);
    expect(sheet.categories.find((row) => row.category === 'marketing')).toMatchObject({ enabled: true });
    expect(await MailPreferenceEventModel.findOne({ email: EMAIL }).lean()).toMatchObject({ enabled: true, trigger: '', ref: '' });
  });

  it('keeps the surface, the trigger and the message, and ties the address to its account', async () => {
    const user = await UserModel.create({ auth: { email: EMAIL }, profile: { first_name: 'Asha' } });
    const sheet = await withEmailSource({ source: 'MWEB', detail: 'mweb.duncit.com' }, () =>
      service.set({
        email: ' Asha@X.in ',
        category: 'marketing',
        enabled: false,
        trigger: 'UNSUBSCRIBE_LINK',
        ref: 'campaign:diwali',
      })
    );
    expect(sheet.email).toBe(EMAIL);
    expect(sheet.categories.find((row) => row.category === 'marketing')).toMatchObject({ enabled: false, required: false });
    expect(await optedOut()).toEqual(['marketing']);

    const [row, ...rest] = await events();
    expect(rest).toEqual([]);
    expect(row).toMatchObject({
      email: EMAIL,
      category: 'marketing',
      enabled: false,
      source: 'MWEB',
      source_detail: 'mweb.duncit.com',
      trigger: 'UNSUBSCRIBE_LINK',
      ref: 'campaign:diwali',
      reason: '',
      reason_at: null,
    });
    expect(String(row.user_id)).toBe(String(user._id));
  });

  it('drops a ref that names no message, and still unsubscribes', async () => {
    await service.set({ email: EMAIL, category: 'marketing', enabled: false, trigger: 'UNSUBSCRIBE_LINK', ref: 'evil:<b>' });
    expect(await optedOut()).toEqual(['marketing']);
    expect((await events())[0]).toMatchObject({ trigger: 'UNSUBSCRIBE_LINK', ref: '' });
  });

  it('reads as not recorded, from the server, when nobody said how', async () => {
    await service.set({ email: EMAIL, category: 'marketing', enabled: false });
    expect((await events())[0]).toMatchObject({ trigger: '', ref: '', source: 'SERVER', source_detail: '', user_id: null });
  });

  it('keeps every click: switching off twice is two rows and one opt-out', async () => {
    await service.set({ email: EMAIL, category: 'marketing', enabled: false, trigger: 'SETTINGS' });
    await service.set({ email: EMAIL, category: 'marketing', enabled: false, trigger: 'UNSUBSCRIBE_LINK' });
    expect((await events()).map((row) => row.trigger)).toEqual(['SETTINGS', 'UNSUBSCRIBE_LINK']);
    expect(await optedOut()).toEqual(['marketing']);
  });

  it.each([
    [{ email: '  ', category: 'marketing' }, 'An email address is required'],
    [{ email: EMAIL, category: 'nonsense' }, /category/i],
    [{ email: EMAIL, category: 'billing' }, /cannot be switched off/i],
  ])('refuses %j and writes nothing', async (input, message) => {
    await expect(service.set({ ...input, enabled: false, trigger: 'SETTINGS' })).rejects.toMatchObject({
      message: expect.stringMatching(message),
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(await MailPreferenceEventModel.countDocuments()).toBe(0);
    expect(await MailPreferenceModel.countDocuments()).toBe(0);
  });
});

describe('recording everything at once', () => {
  it('writes one row per optional category, each with the same trigger and message', async () => {
    await service.setAll({ email: EMAIL, enabled: false, trigger: 'UNSUBSCRIBE_LINK_ALL', ref: 'template:welcome' });
    const rows = await events();
    expect(rows.map((row) => row.category).sort()).toEqual([...OPTIONAL_MAIL_CATEGORIES].sort());
    expect(new Set(rows.map((row) => `${row.trigger}|${row.ref}`))).toEqual(new Set(['UNSUBSCRIBE_LINK_ALL|template:welcome']));
    expect((await optedOut()).sort()).toEqual([...OPTIONAL_MAIL_CATEGORIES].sort());
  });

  it('refuses an empty address', async () => {
    await expect(service.setAll({ email: '', enabled: false, trigger: 'SETTINGS_ALL' })).rejects.toThrow('An email address is required');
  });
});

describe('the confirmation', () => {
  it('goes out for an opt-out, never for switching something back on', async () => {
    await service.set({ email: EMAIL, category: 'marketing', enabled: true, trigger: 'SETTINGS' });
    await settle();
    expect(sendUnsubscribeConfirmationEmail).not.toHaveBeenCalled();

    await service.set({ email: EMAIL, category: 'marketing', enabled: false, trigger: 'SETTINGS' });
    await settle();
    expect(sendUnsubscribeConfirmationEmail).toHaveBeenCalledTimes(1);
    expect(sendUnsubscribeConfirmationEmail).toHaveBeenCalledWith({ to: EMAIL });
  });

  it('is kept back when the caller says nobody opted out of anything', async () => {
    await service.apply(EMAIL, ['marketing'], false, { trigger: 'SIGNUP', confirm: false });
    await settle();
    expect(sendUnsubscribeConfirmationEmail).not.toHaveBeenCalled();
    expect((await events())[0]).toMatchObject({ trigger: 'SIGNUP', enabled: false });
  });

  it('never undoes the switch when it cannot be sent', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    sendUnsubscribeConfirmationEmail.mockRejectedValue(new Error('smtp down'));
    await service.set({ email: EMAIL, category: 'marketing', enabled: false, trigger: 'SETTINGS' });
    await settle();
    expect(await optedOut()).toEqual(['marketing']);
    expect(warn).toHaveBeenCalledWith('mailPreference', 'confirm', expect.objectContaining({ email: EMAIL }));
  });
});

describe('a reason given afterwards', () => {
  it('lands on every opt-out of the last half hour that has none yet, with the time it was given', async () => {
    const before = Date.now();
    await service.setAll({ email: EMAIL, enabled: false, trigger: 'SETTINGS_ALL' });
    await expect(service.noteReason(' ASHA@x.in ', 'TOO_MANY')).resolves.toBe(true);
    const rows = await events();
    expect(rows).toHaveLength(OPTIONAL_MAIL_CATEGORIES.length);
    for (const row of rows) {
      expect(row.reason).toBe('TOO_MANY');
      expect(row.reason_at?.getTime()).toBeGreaterThanOrEqual(before);
    }
  });

  it('keeps the first answer: a second one changes nothing and says so', async () => {
    await service.set({ email: EMAIL, category: 'marketing', enabled: false, trigger: 'SETTINGS' });
    await expect(service.noteReason(EMAIL, 'PRIVACY')).resolves.toBe(true);
    const first = await events();
    await expect(service.noteReason(EMAIL, 'OTHER')).resolves.toBe(false);
    expect(await events()).toEqual(first);
  });

  it('goes to a row from before reasons were recorded, which has no reason field at all', async () => {
    await MailPreferenceEventModel.collection.insertOne({
      email: EMAIL,
      category: 'marketing',
      enabled: false,
      source: 'SERVER',
      created_at: new Date(),
    });
    await expect(service.noteReason(EMAIL, 'NEVER_ASKED')).resolves.toBe(true);
    expect((await events())[0]).toMatchObject({ reason: 'NEVER_ASKED' });
  });

  it('belongs to a change inside the window and to none outside it', async () => {
    const inside = await eventAged(REASON_WINDOW_MS - 60_000);
    const outside = await eventAged(REASON_WINDOW_MS + 60_000);
    await expect(service.noteReason(EMAIL, 'NOT_RELEVANT')).resolves.toBe(true);
    const reasons = new Map((await events()).map((row) => [String(row._id), row.reason]));
    expect(reasons.get(String(inside._id))).toBe('NOT_RELEVANT');
    expect(reasons.get(String(outside._id))).toBe('');
  });

  it('is refused quietly when there is no opt-out to explain', async () => {
    await eventAged(REASON_WINDOW_MS + 1_000);
    await eventAged(0, { enabled: true });
    await eventAged(0, { email: 'ravi@x.in' });
    await expect(service.noteReason(EMAIL, 'TOO_MANY')).resolves.toBe(false);
    expect((await events()).map((row) => row.reason)).toEqual(['', '', '']);
  });

  it('needs an address', async () => {
    await expect(service.noteReason('   ', 'TOO_MANY')).rejects.toMatchObject({
      message: 'An email address is required',
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });
});

describe('the send path', () => {
  beforeEach(async () => {
    await service.apply(EMAIL, ['marketing'], false, { trigger: 'SETTINGS', confirm: false });
  });

  it('holds back what one address switched off, and nothing else', async () => {
    await expect(service.allows(' ASHA@x.in', 'marketing')).resolves.toBe(false);
    await expect(service.allows(EMAIL, 'notification')).resolves.toBe(true);
    await expect(service.allows('ravi@x.in', 'marketing')).resolves.toBe(true);
    await expect(service.allows('  ', 'marketing')).resolves.toBe(true);
  });

  it('never asks about a kind nobody can switch off', async () => {
    const read = jest.spyOn(MailPreferenceModel, 'findOne');
    await expect(service.allows(EMAIL, 'billing')).resolves.toBe(true);
    await expect(service.allowedRecipients([EMAIL], 'authentication')).resolves.toEqual({ allowed: [EMAIL], suppressed: [] });
    expect(read).not.toHaveBeenCalled();
  });

  it('splits a batch into who still wants it and who does not', async () => {
    await expect(service.allowedRecipients(['Asha@X.in', 'ravi@x.in'], 'marketing')).resolves.toEqual({
      allowed: ['ravi@x.in'],
      suppressed: ['Asha@X.in'],
    });
    await expect(service.allowedRecipients([], 'marketing')).resolves.toEqual({ allowed: [], suppressed: [] });
  });

  it('lets mail through when the preferences cannot be read, and logs why', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const down = () => {
      throw new Error('mongo down');
    };
    jest.spyOn(MailPreferenceModel, 'findOne').mockImplementation(down);
    jest.spyOn(MailPreferenceModel, 'find').mockImplementation(down);
    await expect(service.allows(EMAIL, 'marketing')).resolves.toBe(true);
    await expect(service.allowedRecipients([EMAIL], 'marketing')).resolves.toEqual({ allowed: [EMAIL], suppressed: [] });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith('mailPreference', 'allows', expect.objectContaining({ email: EMAIL }));
    expect(warn).toHaveBeenCalledWith('mailPreference', 'allowedRecipients', expect.objectContaining({ mailCategory: 'marketing' }));
  });
});

describe('the stored row', () => {
  it('refuses a trigger or a reason that is not on the list', async () => {
    const row = { email: EMAIL, user_id: new Types.ObjectId(), category: 'marketing', enabled: false };
    await expect(MailPreferenceEventModel.create({ ...row, trigger: 'HACKED' })).rejects.toThrow(/trigger/);
    await expect(MailPreferenceEventModel.create({ ...row, reason: 'BORED' })).rejects.toThrow(/reason/);
  });
});
