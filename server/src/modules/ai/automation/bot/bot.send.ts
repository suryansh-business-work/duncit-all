import { logs } from '@observability/log';
import { whatsappService } from '@modules/crm/whatsapp/whatsapp.service';
import { assertMaySend, assertMayWrite, checkContent, deliver } from '@modules/crm/whatsapp/whatsapp.messages';
import { sendSessionText } from '@modules/platform/aisensy/aisensy.session';
import { isWhatsappDestination } from '@utils/phone';
import { DEFAULT_PROVIDER, type IAutomationRun, type WhatsappProvider } from '../automation.model';
import { renderVars } from '../automation.vars';
import { str } from '../automation.graph';
import type { StepContext, StepResult } from '../automation.types';
import { DEFAULT_NUMBER } from './bot.routing';
import { noteBotSent, type ChatRef } from './bot.state';
import { recordBotEvent } from './bot.events';

/**
 * The bot's own messages: free text on either provider, files on OpenWA.
 *
 * OpenWA sends through the same `deliver` the CRM uses, so a bot's message shows
 * in the CRM chat (named "Bot · <flow>"), counts against the number's daily limit
 * and is refused for a person who opted out — the bot never gets a looser rule
 * than a person typing. AiSensy sends a session message, which WhatsApp accepts
 * only inside the 24 hours after the contact last wrote.
 */
export const BOT_SENDER_PREFIX = 'Bot · ';

export const providerOfRun = (run: Pick<IAutomationRun, 'provider'>): WhatsappProvider => run.provider ?? DEFAULT_PROVIDER;

export const chatOf = (run: Pick<IAutomationRun, 'provider' | 'account_key' | 'contact'>): ChatRef => ({
  provider: providerOfRun(run),
  account_key: run.account_key || DEFAULT_NUMBER,
  contact_key: run.contact.phone,
});

type MediaKind = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';

export interface Outgoing {
  kind: 'TEXT' | MediaKind;
  text: string;
  media_url?: string;
  file_name?: string;
}

/**
 * Log a bot's send — and remember it, so its echo on OpenWA is not read as a
 * person writing. Never throws: the message has already gone (or failed), and a
 * bookkeeping write must not turn a sent message into a "failed" one.
 */
export async function noteSend(run: IAutomationRun, ok: boolean, text: string, detail: string): Promise<void> {
  const ref = chatOf(run);
  if (ok) {
    await noteBotSent(ref).catch((error: unknown) =>
      logs.server.warn('whatsapp-bot', 'bot_at', { error, provider: ref.provider, account: ref.account_key })
    );
  }
  await recordBotEvent({
    ...ref,
    type: ok ? 'SENT' : 'SEND_FAILED',
    flow_id: String(run.flow_id),
    flow_name: run.flow_name,
    run_id: String(run._id),
    text,
    detail,
  });
}

/**
 * One message out of a linked OpenWA number, under the same rules a person in
 * the CRM is held to: opt-outs refused, the number's daily limit counted, the
 * message shown in the CRM chat under `senderName`. Throws with the reason when
 * the gateway refuses it.
 */
export async function sendOpenWaMessage(account: string, phone: string, out: Outgoing, senderName: string): Promise<string> {
  const content = checkContent({ kind: out.kind, text: out.text, media_url: out.media_url ?? null, file_name: out.file_name ?? null });
  await assertMayWrite(phone);
  const conn = await whatsappService.getConnection(account || DEFAULT_NUMBER);
  await assertMaySend(conn);
  const result = await deliver(conn, { ...content, phone }, { id: null, name: senderName.slice(0, 120) });
  if (!result.ok) throw new Error(result.reason);
  return `Sent from ${conn.phone ?? 'the linked number'}`;
}

const viaOpenWa = (run: IAutomationRun, out: Outgoing): Promise<string> =>
  sendOpenWaMessage(run.account_key || DEFAULT_NUMBER, run.contact.phone, out, `${BOT_SENDER_PREFIX}${run.flow_name}`);

async function viaAisensy(run: IAutomationRun, out: Outgoing): Promise<string> {
  if (out.kind !== 'TEXT') throw new Error('An AiSensy bot sends files only inside an approved template');
  const id = await sendSessionText(run.account_key || DEFAULT_NUMBER, run.contact.phone, out.text);
  return id ? `Sent as a session message (${id})` : 'Sent as a session message';
}

const transcriptLine = (out: Outgoing, delivered: boolean) => ({
  direction: 'OUT' as const,
  kind: out.kind === 'TEXT' ? 'text' : 'media',
  text: out.media_url ? [out.text, out.media_url].filter(Boolean).join('\n') : out.text,
  subject: '',
  html: '',
  template_name: '',
  buttons: [],
  delivered,
});

async function send(ctx: StepContext, out: Outgoing): Promise<StepResult> {
  const { run } = ctx;
  if (!isWhatsappDestination(run.contact.phone)) {
    return { handle: 'next', status: 'SKIPPED', detail: 'The contact has no valid WhatsApp number' };
  }
  if (!ctx.live) return { handle: 'next', status: 'OK', detail: 'Previewed (not sent)', message: transcriptLine(out, false) };
  // What the log shows: the words, then the file link.
  const logged = [out.text, out.media_url].filter(Boolean).join('\n');
  try {
    const detail = providerOfRun(run) === 'OPENWA' ? await viaOpenWa(run, out) : await viaAisensy(run, out);
    await noteSend(run, true, logged, detail);
    return { handle: 'next', status: 'OK', detail, message: transcriptLine(out, true) };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    await noteSend(run, false, logged, detail);
    return { handle: 'next', status: 'FAILED', detail, message: transcriptLine(out, false) };
  }
}

export async function sendTextStep(ctx: StepContext): Promise<StepResult> {
  const text = renderVars(str(ctx.node.data.text), ctx.vars).trim();
  if (!text) return { handle: 'next', status: 'SKIPPED', detail: 'The message came out empty' };
  return send(ctx, { kind: 'TEXT', text });
}

const MEDIA: readonly string[] = ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'] satisfies readonly MediaKind[];
const isMediaKind = (kind: string): kind is MediaKind => MEDIA.includes(kind);

export async function sendMediaStep(ctx: StepContext): Promise<StepResult> {
  const kind = str(ctx.node.data.media_kind);
  const url = renderVars(str(ctx.node.data.media_url), ctx.vars).trim();
  if (!isMediaKind(kind) || !url) return { handle: 'next', status: 'SKIPPED', detail: 'The file link came out empty' };
  return send(ctx, {
    kind,
    text: renderVars(str(ctx.node.data.caption), ctx.vars).trim(),
    media_url: url,
    file_name: renderVars(str(ctx.node.data.file_name), ctx.vars).trim() || undefined,
  });
}
