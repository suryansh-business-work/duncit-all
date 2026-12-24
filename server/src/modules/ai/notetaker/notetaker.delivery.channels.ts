/**
 * The three ways a rule reaches people. Each sends one message to one recipient and throws a plain
 * reason when it could not, so the delivery row says why and a retry knows what to fix.
 */
import { logs } from '@observability/log';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { resolveCampaign } from '@modules/crm/marketing/waCampaign.template';
import { isSlackConfigured, postMessage } from '@modules/platform/slack/slack.gateway';
import { WaMessageLogModel } from '@modules/platform/whatsapp/waMessageLog.model';
import { sendHtmlEmail } from '@services/email/email.service';
import { momHtml, momSlack, momWhatsappParams, type MomDoc } from './notetaker.mom';
import type { LeanNotetakerMeeting } from './notetaker.model';

/** The log key every Notetaker WhatsApp message carries, so the WhatsApp logs can be filtered to them. */
export const WA_NOTETAKER_EVENT = 'NOTETAKER';

export async function sendByEmail(to: string, doc: MomDoc): Promise<void> {
  const res = await sendHtmlEmail({ to, subject: doc.subject, html: momHtml(doc), category: 'notification', source_detail: 'notetaker' });
  if (res.skipped) throw new Error(res.reason || 'The mail was not sent.');
}

export async function sendBySlack(channel: string, doc: MomDoc): Promise<void> {
  if (!(await isSlackConfigured())) throw new Error('Slack is not connected. Ask Tech to connect it.');
  await postMessage({ channel: channel.replace(/^#/, ''), text: momSlack(doc), mrkdwn: true, unfurl_links: false });
}

/** How many variables ({{1}}, {{2}} …) the approved template takes; 2 when it cannot be read. */
const variablesOf = (body: string | undefined): number => Math.max(0, ...[...(body ?? '').matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]))) || 2;

/** An already-approved template (campaign) of the Communications portal; this never creates one. */
export async function sendByWhatsapp(number: string, campaign: string, doc: MomDoc, meeting: LeanNotetakerMeeting): Promise<void> {
  const resolved = await resolveCampaign(campaign);
  if (resolved.readable && !resolved.known) throw new Error(`The WhatsApp template "${campaign}" does not exist in the Communications portal.`);
  const params = momWhatsappParams(doc, variablesOf(resolved.template?.body));
  const userName = meeting.owner_name || 'there';
  const startedAt = Date.now();
  const log = {
    event_key: WA_NOTETAKER_EVENT,
    campaign,
    category: 'notification',
    audience: 'USER',
    entity_id: String(meeting._id),
    destination: number,
    user_name: userName,
    params,
    media_url: resolved.media?.url ?? '',
    media_filename: resolved.media?.filename ?? '',
    template_category: resolved.template_category,
    msg_rate: resolved.msg_rate,
    holds_slot: false,
  };
  try {
    const sent = await aisensyService.send({ campaign_name: campaign, destination: number, user_name: userName, template_params: params, media: resolved.media ?? undefined });
    await WaMessageLogModel.create({ ...log, status: 'SENT', reason: '', submitted_message_id: sent.submitted_message_id, duration_ms: Date.now() - startedAt }).catch((error: unknown) =>
      logs.server.warn('notetaker', 'wa-log', { error })
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await WaMessageLogModel.create({ ...log, status: 'FAILED', reason: reason.slice(0, 500), duration_ms: Date.now() - startedAt }).catch((logError: unknown) =>
      logs.server.warn('notetaker', 'wa-log', { error: logError })
    );
    throw error;
  }
}

