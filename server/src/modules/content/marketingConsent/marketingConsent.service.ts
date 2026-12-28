import { UserModel } from '@modules/access/user/user.model';
import { MailPreferenceEventModel } from '@modules/content/mailPreference/mailPreference.model';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { WaPreferenceEventModel } from '@modules/platform/whatsapp/waPreference.model';
import { whatsappPreferenceService } from '@modules/platform/whatsapp/whatsapp.preference.service';
import { MARKETING_WORDING_KEYS } from './marketingWording';
import { PushPreferenceEventModel } from './pushPreference.model';
import { setPromotionalPush, wantsPromotionalPush } from './pushPreference.service';

/**
 * Where one person stands on marketing, channel by channel, and whether they
 * ever said yes. `enabled` is what campaigns act on today; `agreed` is the
 * proof. An account from before consent was asked reads enabled and not agreed:
 * this module shows that gap and never closes it on the person's behalf.
 */

export const MARKETING_CHANNELS = ['EMAIL', 'WHATSAPP', 'PUSH'] as const;
export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];

const MARKETING = 'marketing';

export interface MarketingConsent {
  channel: MarketingChannel;
  /** False when there is no address or number to write to. */
  reachable: boolean;
  enabled: boolean;
  agreed: boolean;
  agreed_at: string | null;
  source: string;
  wording: string;
  wording_version: string;
}

interface Answer {
  enabled: boolean;
  source?: string | null;
  wording?: string;
  wording_version?: string;
  created_at: Date;
}

const NEWEST = { created_at: -1, _id: -1 } as const;
const ANSWER = 'enabled source wording wording_version created_at';

/** The last word they gave on a channel is the only one that counts: a yes they later took back is no longer one. */
function consentOf(channel: MarketingChannel, reachable: boolean, enabled: boolean, last: Answer | null): MarketingConsent {
  const yes = enabled && last?.enabled ? last : null;
  return {
    channel,
    reachable,
    enabled,
    agreed: yes !== null,
    agreed_at: yes?.created_at.toISOString() ?? null,
    source: yes?.source ?? '',
    wording: yes?.wording ?? '',
    wording_version: yes?.wording_version ?? '',
  };
}

const isOn = (sheet: { categories: { category: string; enabled: boolean }[] }): boolean =>
  sheet.categories.some((row) => row.category === MARKETING && row.enabled);

async function emailOf(userId: string): Promise<string> {
  const user = await UserModel.findById(userId).select('auth.email').lean();
  return user?.auth?.email?.trim().toLowerCase() ?? '';
}

async function byEmail(userId: string): Promise<MarketingConsent> {
  const email = await emailOf(userId);
  if (!email) return consentOf('EMAIL', false, false, null);
  const [sheet, last] = await Promise.all([
    mailPreferenceService.forEmail(email),
    MailPreferenceEventModel.findOne({ email, category: MARKETING }).sort(NEWEST).select(ANSWER).lean<Answer>(),
  ]);
  return consentOf('EMAIL', true, isOn(sheet), last);
}

async function byWhatsapp(userId: string): Promise<MarketingConsent> {
  const sheet = await whatsappPreferenceService.mine(userId);
  if (!sheet.reachable) return consentOf('WHATSAPP', false, false, null);
  const last = await WaPreferenceEventModel.findOne({ destination: sheet.destination, category: MARKETING })
    .sort(NEWEST)
    .select(ANSWER)
    .lean<Answer>();
  return consentOf('WHATSAPP', true, isOn(sheet), last);
}

async function byPush(userId: string): Promise<MarketingConsent> {
  const [enabled, last] = await Promise.all([
    wantsPromotionalPush(userId),
    PushPreferenceEventModel.findOne({ user_id: userId }).sort(NEWEST).select(ANSWER).lean<Answer>(),
  ]);
  return consentOf('PUSH', true, enabled, last);
}

/** One write per channel, through the service that already owns that channel. */
const WRITE: Record<MarketingChannel, (userId: string, agreed: boolean) => Promise<unknown>> = {
  EMAIL: async (userId, enabled) =>
    mailPreferenceService.set({ email: await emailOf(userId), category: MARKETING, enabled, trigger: 'SETTINGS', wordingKey: MARKETING_WORDING_KEYS.EMAIL }),
  WHATSAPP: (userId, enabled) => whatsappPreferenceService.setMine(userId, MARKETING, enabled, 'SETTINGS', MARKETING_WORDING_KEYS.WHATSAPP),
  PUSH: setPromotionalPush,
};

export const marketingConsentService = {
  mine: (userId: string): Promise<MarketingConsent[]> => Promise.all([byEmail(userId), byWhatsapp(userId), byPush(userId)]),

  async set(userId: string, channel: MarketingChannel, agreed: boolean): Promise<MarketingConsent[]> {
    await WRITE[channel](userId, agreed);
    return marketingConsentService.mine(userId);
  },
};
