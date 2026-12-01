/**
 * Who may read and change email preferences: a signed-in person their own, the
 * holder of a signed link that one address, and the Communications and Marketing
 * consoles the log — nobody else.
 */
jest.mock('@services/email/email.service', () => ({
  sendUnsubscribeConfirmationEmail: jest.fn().mockResolvedValue({ skipped: false }),
}));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { OPTIONAL_MAIL_CATEGORIES } from '../../mailPreference.categories';
import { MailPreferenceEventModel, MailPreferenceModel } from '../../mailPreference.model';
import { mailPreferenceResolvers } from '../../mailPreference.resolver';
import { encodeMailPreferenceEmail, mailPreferenceToken } from '../../mailPreference.token';

const { Query, Mutation } = mailPreferenceResolvers;
const EMAIL = 'asha@x.in';
const READERS = ['SUPER_ADMIN', 'CITY_ADMIN', 'COMMUNICATIONS_MANAGER', 'MARKETING_MANAGER'];
const REFUSED = ['USER', 'SUPPORT_USER', 'HOST', 'FINANCE_MANAGER', 'LOGS_MANAGER'];

const link = (email = EMAIL) => ({ e: encodeMailPreferenceEmail(email), t: mailPreferenceToken(email) });
/** A refusal is thrown or rejected depending on whether the resolver awaits: both read the same here. */
const call = async <T>(fn: () => T | Promise<T>) => fn();
const events = () => MailPreferenceEventModel.find({}).lean();

async function member(email: string | null = EMAIL) {
  const user = await UserModel.create({ auth: email ? { email } : {}, profile: { first_name: 'Asha' } });
  return makeContext({ id: String(user._id), roles: ['USER'] });
}

const READS: [string, (ctx: ReturnType<typeof makeContext>) => unknown][] = [
  ['mailPreferenceAnalytics', (ctx) => Query.mailPreferenceAnalytics({}, { range_days: 30 }, ctx)],
  ['mailPreferenceLogsTable', (ctx) => Query.mailPreferenceLogsTable({}, { query: null }, ctx)],
  ['mailPreferenceLogDetail', (ctx) => Query.mailPreferenceLogDetail({}, { id: String(new Types.ObjectId()) }, ctx)],
];

describe('the log', () => {
  describe.each(READS)('%s', (_name, read) => {
    it.each(READERS)('is read by %s', async (role) => {
      await expect(call(() => read(makeContext({ roles: [role] })))).resolves.toBeDefined();
    });

    it.each(REFUSED)('is refused to %s', async (role) => {
      await expect(call(() => read(makeContext({ roles: [role] })))).rejects.toMatchObject({
        message: 'Access Denied',
        extensions: { code: 'FORBIDDEN' },
      });
    });

    it('is refused to nobody signed in', async () => {
      await expect(call(() => read(makeContext(null)))).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    });
  });

  it('opens the change it was asked for', async () => {
    const doc = await MailPreferenceEventModel.create({ email: EMAIL, category: 'marketing', enabled: false, trigger: 'SIGNUP' });
    const detail = await Query.mailPreferenceLogDetail({}, { id: String(doc._id) }, makeContext({ roles: ['COMMUNICATIONS_MANAGER'] }));
    expect(detail?.log).toMatchObject({ id: String(doc._id), trigger: 'SIGNUP' });
  });
});

describe('a signed-in person', () => {
  it('reads the sheet of the address on their account, not of the token', async () => {
    await MailPreferenceModel.create({ email: EMAIL, opted_out: ['marketing'] });
    const sheet = await Query.myMailPreferences({}, {}, await member());
    expect(sheet.email).toBe(EMAIL);
    expect(sheet.categories.find((row) => row.category === 'marketing')?.enabled).toBe(false);
    await expect(Query.myMailPreferences({}, {}, makeContext(null))).rejects.toMatchObject({
      extensions: { code: 'UNAUTHENTICATED' },
    });
  });

  it('switches one kind of email off as SETTINGS, with the message that brought them', async () => {
    const sheet = await Mutation.setMyMailPreference({}, { category: 'marketing', enabled: false, ref: 'campaign:diwali' }, await member());
    expect(sheet.categories.find((row) => row.category === 'marketing')?.enabled).toBe(false);
    expect(await events()).toEqual([
      expect.objectContaining({ email: EMAIL, trigger: 'SETTINGS', ref: 'campaign:diwali', enabled: false }),
    ]);
  });

  it('switches everything off as SETTINGS_ALL; an older app sends no ref', async () => {
    await Mutation.setAllMyMailPreferences({}, { enabled: false }, await member());
    const rows = await events();
    expect(rows).toHaveLength(OPTIONAL_MAIL_CATEGORIES.length);
    expect(rows.every((row) => row.trigger === 'SETTINGS_ALL' && row.ref === '')).toBe(true);
  });

  it('says why afterwards, for their own address alone', async () => {
    const ctx = await member();
    await MailPreferenceEventModel.create({ email: 'ravi@x.in', category: 'marketing', enabled: false });
    await Mutation.setMyMailPreference({}, { category: 'marketing', enabled: false }, ctx);
    await expect(Mutation.noteMyMailOptOutReason({}, { reason: 'PRIVACY' }, ctx)).resolves.toBe(true);
    const reasons = new Map((await events()).map((row) => [row.email, row.reason]));
    expect(reasons).toEqual(new Map([[EMAIL, 'PRIVACY'], ['ravi@x.in', '']]));
  });

  it('is told there was nothing to explain', async () => {
    await expect(Mutation.noteMyMailOptOutReason({}, { reason: 'PRIVACY' }, await member())).resolves.toBe(false);
  });

  it('cannot give a reason or switch anything with no email on the account', async () => {
    const ctx = await member(null);
    const refusal = { message: 'Your account has no email address', extensions: { code: 'BAD_USER_INPUT' } };
    await expect(Mutation.noteMyMailOptOutReason({}, { reason: 'OTHER' }, ctx)).rejects.toMatchObject(refusal);
    await expect(Mutation.setMyMailPreference({}, { category: 'marketing', enabled: false }, ctx)).rejects.toMatchObject(refusal);
  });

  it('must be signed in', async () => {
    const anonymous = makeContext(null);
    const refusal = { extensions: { code: 'UNAUTHENTICATED' } };
    await expect(Mutation.setMyMailPreference({}, { category: 'marketing', enabled: false }, anonymous)).rejects.toMatchObject(refusal);
    await expect(Mutation.setAllMyMailPreferences({}, { enabled: false }, anonymous)).rejects.toMatchObject(refusal);
    await expect(Mutation.noteMyMailOptOutReason({}, { reason: 'OTHER' }, anonymous)).rejects.toMatchObject(refusal);
    expect(await MailPreferenceEventModel.countDocuments()).toBe(0);
  });
});

describe('an unsubscribe link', () => {
  it('switches one kind off for the address it was signed for', async () => {
    const args = { ...link(), category: 'marketing', enabled: false, ref: 'template:pod-reminder' };
    const sheet = await call(() => Mutation.setMailPreferenceByToken({}, args));
    expect(sheet.email).toBe(EMAIL);
    expect(await events()).toEqual([
      expect.objectContaining({ email: EMAIL, trigger: 'UNSUBSCRIBE_LINK', ref: 'template:pod-reminder' }),
    ]);
  });

  it('switches everything off in one click, with or without the message it was in', async () => {
    await call(() => Mutation.unsubscribeAllByToken({}, link()));
    const rows = await events();
    expect(rows).toHaveLength(OPTIONAL_MAIL_CATEGORIES.length);
    expect(rows.every((row) => row.trigger === 'UNSUBSCRIBE_LINK_ALL' && row.ref === '')).toBe(true);
    await call(() => Mutation.unsubscribeAllByToken({}, { ...link(), ref: 'campaign:diwali' }));
    expect(await MailPreferenceEventModel.countDocuments({ ref: 'campaign:diwali' })).toBe(OPTIONAL_MAIL_CATEGORIES.length);
  });

  it('carries a reason too, with no sign-in', async () => {
    await call(() => Mutation.unsubscribeAllByToken({}, link()));
    await expect(call(() => Mutation.noteMailOptOutReasonByToken({}, { ...link(), reason: 'NEVER_ASKED' }))).resolves.toBe(true);
    expect((await events()).every((row) => row.reason === 'NEVER_ASKED')).toBe(true);
    await expect(call(() => Mutation.noteMailOptOutReasonByToken({}, { ...link(), reason: 'OTHER' }))).resolves.toBe(false);
  });

  it('still reads the sheet it opens on', async () => {
    const sheet = await call(() => Query.mailPreferencesByToken({}, link()));
    expect(sheet.email).toBe(EMAIL);
  });

  it.each([
    ['a signature for another address', { e: encodeMailPreferenceEmail(EMAIL), t: mailPreferenceToken('ravi@x.in') }],
    ['no signature', { e: encodeMailPreferenceEmail(EMAIL), t: '' }],
    ['a mangled address', { e: 'not-base64!!', t: mailPreferenceToken(EMAIL) }],
  ])('with %s changes nothing and reads nothing', async (_name, bad) => {
    const refusal = { message: 'This unsubscribe link is not valid any more', extensions: { code: 'FORBIDDEN' } };
    const attempts = [
      () => Mutation.setMailPreferenceByToken({}, { ...bad, category: 'marketing', enabled: false, ref: 'campaign:diwali' }),
      () => Mutation.unsubscribeAllByToken({}, { ...bad, ref: 'campaign:diwali' }),
      () => Mutation.noteMailOptOutReasonByToken({}, { ...bad, reason: 'OTHER' }),
      () => Query.mailPreferencesByToken({}, bad),
    ];
    for (const attempt of attempts) {
      await expect(call<unknown>(attempt)).rejects.toMatchObject(refusal);
    }
    expect(await MailPreferenceEventModel.countDocuments()).toBe(0);
    expect(await MailPreferenceModel.countDocuments()).toBe(0);
  });
});
