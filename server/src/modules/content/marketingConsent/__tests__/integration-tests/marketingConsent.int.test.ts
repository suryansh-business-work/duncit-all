/**
 * A person's yes or no to marketing, against a real database: the state it
 * starts from, the proof each yes leaves, what a later no does to it, and that
 * nobody can answer for somebody else.
 */
jest.mock('@services/email/email.service', () => ({
  sendUnsubscribeConfirmationEmail: jest.fn().mockResolvedValue({ skipped: false }),
}));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { withEmailSource } from '@modules/content/emailLog/emailLog.service';
import { MailPreferenceEventModel } from '@modules/content/mailPreference/mailPreference.model';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { WaPreferenceEventModel } from '@modules/platform/whatsapp/waPreference.model';
import { whatsappPreferenceService } from '@modules/platform/whatsapp/whatsapp.preference.service';
import { TranslationModel } from '@modules/platform/localization/localization.model';
import { localizationService } from '@modules/platform/localization/localization.service';
import { SHIPPED_CLIENT_KEYS } from '@modules/platform/localization/shipped-keys';
import { marketingConsentService as service, type MarketingChannel } from '../../marketingConsent.service';
import { marketingConsentResolvers } from '../../marketingConsent.resolver';
import { MARKETING_WORDING_KEYS, NO_WORDING, marketingWording, wordingVersion } from '../../marketingWording';
import { PushPreferenceEventModel, PushPreferenceModel } from '../../pushPreference.model';
import { promotionalPushOff, setPromotionalPush } from '../../pushPreference.service';

const PUSH_TEXT = 'Send me offers as notifications.';
const EMAIL_TEXT = 'Send me offers by email.';

let line = 9876500000;
const member = async (auth: Record<string, unknown> = {}) =>
  String(
    (
      await UserModel.create({
        auth: { email: `m${new Types.ObjectId()}@duncit.com`, phone: { extension: '+91', number: String((line += 1)) }, ...auth },
        profile: { first_name: 'Asha' },
      })
    )._id
  );
const row = async (userId: string, channel: MarketingChannel) => (await service.mine(userId)).find((item) => item.channel === channel);
const say = (key: string, text: string) =>
  TranslationModel.findOneAndUpdate({ key }, { $set: { 'values.en': text } }, { upsert: true });

beforeEach(async () => {
  jest.spyOn(localizationService, 'defaultLocaleCode').mockResolvedValue('en');
  await say(MARKETING_WORDING_KEYS.PUSH, PUSH_TEXT);
  await say(MARKETING_WORDING_KEYS.EMAIL, EMAIL_TEXT);
});
afterEach(() => jest.restoreAllMocks());

describe('somebody who was never asked', () => {
  it('keeps receiving, and is never shown as having said yes', async () => {
    const id = await member();
    expect((await service.mine(id)).map((item) => [item.channel, item.reachable, item.enabled, item.agreed, item.agreed_at])).toEqual([
      ['EMAIL', true, true, false, null],
      ['WHATSAPP', true, true, false, null],
      ['PUSH', true, true, false, null],
    ]);
  });

  it('is unreachable where there is no address or number', async () => {
    const noNumber = await member({ phone: undefined });
    expect(await row(noNumber, 'WHATSAPP')).toMatchObject({ reachable: false, enabled: false, agreed: false });
    expect(await row(String(new Types.ObjectId()), 'EMAIL')).toMatchObject({ reachable: false, enabled: false, agreed: false });
  });
});

describe('a yes', () => {
  it.each(['EMAIL', 'WHATSAPP', 'PUSH'] as const)('on %s keeps where, when and to which words', async (channel) => {
    const id = await member();
    const rows = await withEmailSource({ source: 'NATIVE', detail: 'android' }, () => service.set(id, channel, true));
    const yes = rows.find((item) => item.channel === channel);
    expect(yes).toMatchObject({ enabled: true, agreed: true, source: 'NATIVE' });
    expect(Date.parse(yes?.agreed_at ?? '')).toBeLessThanOrEqual(Date.now());
    expect(yes?.wording_version).toBe(wordingVersion(yes?.wording ?? ''));
    expect(rows.filter((item) => item.channel !== channel).every((item) => !item.agreed)).toBe(true);
  });

  it('keeps the words as they were, whatever they are changed to later', async () => {
    const id = await member();
    await service.set(id, 'PUSH', true);
    await say(MARKETING_WORDING_KEYS.PUSH, 'Something else entirely.');
    expect(await row(id, 'PUSH')).toMatchObject({ wording: PUSH_TEXT, wording_version: wordingVersion(PUSH_TEXT) });
    const later = await member();
    await service.set(later, 'PUSH', true);
    expect((await row(later, 'PUSH'))?.wording_version).not.toBe(wordingVersion(PUSH_TEXT));
  });

  it('given at sign-up counts, with the words of the sign-up box', async () => {
    const id = await member();
    await say(MARKETING_WORDING_KEYS.SIGNUP, 'Tick to hear from us.');
    await whatsappPreferenceService.setMine(id, 'marketing', true, 'SIGNUP');
    expect(await row(id, 'WHATSAPP')).toMatchObject({ agreed: true, wording: 'Tick to hear from us.' });
  });

  it('by a keyword reply answers none of our words', async () => {
    await whatsappPreferenceService.applyReplyKeyword('919876543210', 'START');
    expect(await WaPreferenceEventModel.findOne({ enabled: true }).lean()).toMatchObject({ trigger: 'REPLY_KEYWORD', ...NO_WORDING });
  });

  it('is stamped on the marketing row alone', async () => {
    await say(MARKETING_WORDING_KEYS.EMAIL_SWITCH, 'Offers and campaigns.');
    await mailPreferenceService.apply('all@x.com', ['marketing', 'support'], true, { trigger: 'SETTINGS_ALL' });
    const saved = await MailPreferenceEventModel.find({ email: 'all@x.com' }).sort({ category: 1 }).lean();
    expect(saved.map((item) => [item.category, item.wording])).toEqual([
      ['marketing', 'Offers and campaigns.'],
      ['support', ''],
    ]);
  });
});

describe('a no', () => {
  it('takes the yes back and records no words, and a new yes counts again', async () => {
    const id = await member();
    for (const channel of ['EMAIL', 'WHATSAPP', 'PUSH'] as const) {
      await service.set(id, channel, true);
      await service.set(id, channel, false);
      expect(await row(id, channel)).toMatchObject({ enabled: false, agreed: false, agreed_at: null, source: '', wording: '' });
    }
    const last = await PushPreferenceEventModel.find({ user_id: id }).sort({ created_at: 1, _id: 1 }).lean();
    expect(last.map((item) => [item.enabled, item.wording])).toEqual([
      [true, PUSH_TEXT],
      [false, ''],
    ]);
    await service.set(id, 'PUSH', true);
    expect(await row(id, 'PUSH')).toMatchObject({ enabled: true, agreed: true });
  });

  it('to push is what a campaign reads, one account at a time', async () => {
    const [asha, bilal] = [await member(), await member()];
    await setPromotionalPush(asha, false);
    expect(await promotionalPushOff([asha, bilal])).toEqual(new Set([asha]));
    expect(await promotionalPushOff([])).toEqual(new Set());
  });

  it('to push is not acted on when its proof could not be written', async () => {
    const id = await member();
    jest.spyOn(PushPreferenceEventModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    await expect(service.set(id, 'PUSH', false)).rejects.toThrow('disk full');
    expect(await PushPreferenceModel.countDocuments({ user_id: id })).toBe(0);
  });
});

describe('an address nobody has', () => {
  it('is refused rather than answered for nobody', async () => {
    await expect(service.set(await member({ email: undefined }), 'EMAIL', true)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('the words themselves', () => {
  it('are the shipped ones until somebody edits them', async () => {
    await TranslationModel.deleteMany({});
    const shipped = SHIPPED_CLIENT_KEYS[MARKETING_WORDING_KEYS.SIGNUP];
    expect(shipped).toBeTruthy();
    expect(await marketingWording(MARKETING_WORDING_KEYS.SIGNUP)).toEqual({ wording: shipped, wording_version: wordingVersion(shipped) });
    jest.spyOn(localizationService, 'defaultLocaleCode').mockResolvedValue('');
    expect((await marketingWording(MARKETING_WORDING_KEYS.SIGNUP)).wording).toBe(shipped);
  });

  it('are blank for no key, and when they cannot be read', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    expect(await marketingWording(null)).toEqual(NO_WORDING);
    jest.spyOn(localizationService, 'defaultLocaleCode').mockRejectedValue(new Error('down'));
    expect(await marketingWording(MARKETING_WORDING_KEYS.PUSH)).toEqual(NO_WORDING);
    expect(warn).toHaveBeenCalledWith('marketingConsent', 'wording', expect.objectContaining({ key: MARKETING_WORDING_KEYS.PUSH }));
    expect(wordingVersion('')).toBe('');
  });
});

describe('over GraphQL', () => {
  const { Query, Mutation } = marketingConsentResolvers;
  const as = (id: string | null) => ({ user: id ? { id, roles: ['USER'] } : null }) as unknown as GraphQLContext;

  it('reads and writes the caller’s own answers', async () => {
    const [asha, bilal] = [await member(), await member()];
    await Mutation.setMyMarketingConsent(null, { channel: 'PUSH', agreed: false }, as(asha));
    expect((await Query.myMarketingConsents(null, {}, as(asha)))[2]).toMatchObject({ channel: 'PUSH', enabled: false });
    expect((await Query.myMarketingConsents(null, {}, as(bilal)))[2]).toMatchObject({ enabled: true });
  });

  it('refuses a visitor', () => {
    expect(() => Query.myMarketingConsents(null, {}, as(null))).toThrow();
    expect(() => Mutation.setMyMarketingConsent(null, { channel: 'PUSH', agreed: true }, as(null))).toThrow();
  });
});
