import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { isWhatsappDestination } from '@utils/phone';
import {
  defaultCampaign,
  INVALID_NUMBER_REASON,
  isAisensyConfigured,
  sendCampaign,
  type CampaignButton,
  type CampaignMedia,
} from './aisensy.gateway';

const badInput = (msg: string) => new GraphQLError(msg, { extensions: { code: 'BAD_USER_INPUT' } });

const trimmed = (v: unknown): string => String(v ?? '').trim();

/** The header asset, or nothing. A blank url is dropped rather than forwarded:
 * an empty `media` key fails the whole send. */
export function toMedia(raw: unknown): CampaignMedia | undefined {
  const media = raw as { url?: unknown; filename?: unknown } | null | undefined;
  const url = trimmed(media?.url);
  return url ? { url, filename: trimmed(media?.filename) } : undefined;
}

/** The CTA link values, dropping any that carries nothing to fill with. */
export function toButtons(raw: unknown): CampaignButton[] {
  const rows = Array.isArray(raw) ? raw : [];
  return rows
    .map((button) => ({ index: Number(button?.index ?? 0) || 0, value: trimmed(button?.value) }))
    .filter((button) => button.value);
}

export const aisensyService = {
  /** Whether a key is configured + the campaign name sends default to. */
  async status() {
    const [configured, default_campaign] = await Promise.all([isAisensyConfigured(), defaultCampaign()]);
    return { configured, default_campaign };
  },

  /**
   * Send a WhatsApp template campaign message — the single entry point used by
   * the Tech portal test and by server-side callers. Every template parameter
   * must be filled: AiSensy silently renders a blank variable in the message.
   */
  async send(input: any, actorId?: string) {
    const campaign_name = trimmed(input.campaign_name) || (await defaultCampaign());
    if (!campaign_name) throw badInput('Campaign name is required');
    const destination = trimmed(input.destination).replace(/^\+/, '');
    if (!isWhatsappDestination(destination)) {
      throw badInput(`${INVALID_NUMBER_REASON} — enter the country code + number, digits only (e.g. 919582998897)`);
    }
    const user_name = trimmed(input.user_name);
    if (!user_name) throw badInput('User name is required');
    const template_params = (input.template_params ?? []).map(trimmed);
    if (template_params.some((param: string) => !param)) {
      throw badInput('Fill every template parameter before sending');
    }
    const submitted_message_id = await sendCampaign({
      campaign_name,
      destination,
      user_name,
      template_params,
      media: toMedia(input.media),
      buttons: toButtons(input.buttons),
      account: trimmed(input.account_key) || null,
      // Only when a person asked: the API log keeps who, the server's own sends stay unattributed.
      ...(actorId ? { actor_id: actorId } : {}),
    });
    logs.server.info('aisensy', 'send', { campaign_name, submitted_message_id });
    return { ok: true, submitted_message_id, message: `Campaign "${campaign_name}" submitted` };
  },
};
