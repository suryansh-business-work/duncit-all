import crypto from 'node:crypto';
import { z } from 'zod';
import { isAisensyConfigured } from '@modules/platform/aisensy/aisensy.gateway';
import { toMedia } from '@modules/platform/aisensy/aisensy.service';
import { WaCampaignModel, type WaCampaignAudience, type WaCampaignButton, type WaCampaignDoc } from '../../waCampaign.model';
import { assertKnownTokens, withoutTokens } from '../../waCampaign.recipients';
import { resolveCampaign, sendExtras, type ResolvedCampaign } from '../../waCampaign.template';
import { assertListSendable, audienceSnapshot, cleanAudience, handPickedOf, keptByHand, type AudienceInput, type CleanAudience } from '../campaignAudience';
import { campaignSettings } from '../campaignSettings.service';
import { utmFor } from '../campaignUtm';
import { CAMPAIGN_LIMITS, WHATSAPP_LIMITS } from '../campaign.limits';
import { bad, flag, line, notFound } from '../campaign.input';
import type { CampaignAudienceKind } from '../campaign.types';
import type { ManualContact } from '../../waCampaign.recipients';
import { KIND, planWhatsapp, requeueUnreached, startFields } from './whatsapp.engine';
import { isOurButton, trackedBase } from './whatsapp.links';
import { estimateCost, type Estimate } from './whatsapp.wallet';

/** Writing, pricing and launching a WhatsApp campaign. Sending it is whatsapp.engine.ts. */

export interface WhatsappCampaignInput {
  id?: string | null;
  name: string;
  description?: string | null;
  audience?: (AudienceInput & { people?: string[] | null; numbers?: ManualContact[] | null }) | null;
  wa_campaign_name?: string | null;
  template_params?: (string | null)[] | null;
  media?: { url?: string | null; filename?: string | null } | null;
  buttons?: ({ index?: number | null; value?: string | null; url?: string | null } | null)[] | null;
  repeat_every_days?: number | null;
  include_unnamed?: boolean | null;
  ignore_quiet?: boolean | null;
}

/** What a message says, whoever it is for. */
export type WhatsappMessage = Pick<WaCampaignDoc, 'wa_campaign_name' | 'template_params' | 'media' | 'buttons'>;
export type WhatsappMessageInput = Pick<WhatsappCampaignInput, 'wa_campaign_name' | 'template_params' | 'media' | 'buttons'>;

const messageSchema = z.object({
  wa_campaign_name: line(WHATSAPP_LIMITS.campaignNameMax),
  template_params: z.array(line(WHATSAPP_LIMITS.paramMax)).max(WHATSAPP_LIMITS.params).nullish().transform((value) => value ?? []),
});

const draftSchema = z.object({
  name: z.string().trim().min(CAMPAIGN_LIMITS.nameMin).max(CAMPAIGN_LIMITS.nameMax),
  description: line(CAMPAIGN_LIMITS.descriptionMax),
  repeat_every_days: z.number().int().min(0).max(WHATSAPP_LIMITS.repeatDaysMax).nullish().transform((value) => value ?? 0),
  include_unnamed: flag(false),
  ignore_quiet: flag(false),
});

const buttonSchema = z.object({
  index: z.number().int().min(0).max(WHATSAPP_LIMITS.buttonIndexMax),
  value: line(WHATSAPP_LIMITS.buttonValueMax),
  url: z.union([z.literal(''), z.url({ protocol: /^https?$/ })]).nullish().transform((value) => value ?? ''),
});

const AUDIENCES: readonly CampaignAudienceKind[] = ['LIST', 'ALL_USERS', 'PEOPLE', 'NUMBERS'];

const STORED: Readonly<Partial<Record<CampaignAudienceKind, WaCampaignAudience>>> = {
  LIST: 'AUDIENCE_LIST',
  ALL_USERS: 'ALL_USERS',
  PEOPLE: 'SPECIFIC_USERS',
  NUMBERS: 'MANUAL_NUMBERS',
};

/** The stored audience as the campaign screens name it. */
export const whatsappAudience = (doc: Pick<WaCampaignDoc, 'audience' | 'audience_list_id' | 'exclude_list_ids' | 'removed_people' | 'forced_people'>): CleanAudience => ({
  kind: KIND[doc.audience],
  list_id: doc.audience_list_id ? String(doc.audience_list_id) : null,
  exclude_list_ids: doc.exclude_list_ids.map(String),
  ...keptByHand(doc),
});

/** The first thing wrong with what was typed, said about its field. */
function parse<T>(schema: z.ZodType<T>, value: unknown, field?: string): T {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const { path, message } = parsed.error.issues[0];
  throw bad(`${[field, ...path].filter((part) => part !== undefined).join('.')}: ${message}`, field ?? String(path[0]));
}

const parseButtons = (raw: WhatsappCampaignInput['buttons']): WaCampaignButton[] => (raw ?? []).map((button) => parse(buttonSchema, button, 'buttons'));

const BRACES = /\{\{|\}\}/;

/** A variable is {{name}} or {{name|fallback}}, and nothing else between the braces: anything else would be sent as it is typed. */
function assertBraces(params: readonly string[]): void {
  if (params.some((param) => BRACES.test(withoutTokens(param)))) {
    throw bad('Write a variable as {{first_name}}, with nothing else between the braces but a fallback, as {{first_name|there}}', 'template_params');
  }
}

/** What a message says as it is kept; the first thing wrong with it is said about its field. */
export function parseMessage(input: WhatsappMessageInput): WhatsappMessage {
  const message = parse(messageSchema, input);
  assertKnownTokens(message.template_params);
  assertBraces(message.template_params);
  return { ...message, buttons: parseButtons(input.buttons), media: toMedia(input.media) ?? null };
}

function toFields(input: WhatsappCampaignInput) {
  const draft = parse(draftSchema, input);
  const audience = cleanAudience(input.audience, AUDIENCES);
  if (draft.repeat_every_days > 0 && audience.kind !== 'LIST') throw bad('Only a campaign sent to an audience list can repeat', 'repeat_every_days');
  return {
    ...draft,
    ...parseMessage(input),
    audience: STORED[audience.kind],
    audience_list_id: audience.list_id,
    exclude_list_ids: audience.exclude_list_ids,
    ...handPickedOf(audience),
    user_ids: audience.kind === 'PEOPLE' ? (input.audience?.people ?? []) : [],
    contacts: audience.kind === 'NUMBERS' ? (input.audience?.numbers ?? []) : [],
  };
}

export async function whatsappCampaignById(campaignId: string): Promise<WaCampaignDoc> {
  const doc = await WaCampaignModel.findOne({ campaign_id: campaignId }).exec();
  if (!doc) throw notFound();
  return doc;
}

const EDITABLE = ['DRAFT', 'SCHEDULED'];

/** Save what was written. A campaign can be changed until it starts going out. */
export async function saveWhatsappCampaign(input: WhatsappCampaignInput, userId: string | null): Promise<WaCampaignDoc> {
  const fields = toFields(input);
  if (!input.id) return WaCampaignModel.create({ ...fields, campaign_id: crypto.randomUUID(), status: 'DRAFT', created_by: userId });
  const saved = await WaCampaignModel.findOneAndUpdate({ campaign_id: input.id, status: { $in: EDITABLE } }, { $set: { ...fields, status: 'DRAFT', scheduled_at: null } }, { new: true });
  if (saved) return saved;
  await whatsappCampaignById(input.id);
  throw bad('That campaign has started and cannot be changed');
}

/** A button of ours needs an address of ours behind it, or its clicks could not be told apart. */
async function assertButtons(buttons: readonly WaCampaignButton[], resolved: ResolvedCampaign): Promise<void> {
  const base = await trackedBase();
  for (const button of buttons) {
    if (button.url && !isOurButton(resolved.template, button.index, base)) {
      throw bad(`Button ${button.index + 1} does not open a ${base} link in its template, so type its value instead of a page`, 'buttons');
    }
    if (!button.url && !button.value) throw bad(`Fill button ${button.index + 1}`, 'buttons');
  }
}

const is = (status: string, wanted: string): boolean => status.toUpperCase() === wanted;

const refuse = (message: string) => bad(message, 'wa_campaign_name');

/** AiSensy refuses, and may still charge for, a message on a campaign that is not live or a template Meta has not approved. */
function assertSendable({ readable, known, status, template }: ResolvedCampaign): void {
  if (!readable) throw refuse('AiSensy could not be asked about that campaign. Check the Project ID and Project API Key in the Tech portal, then try again.');
  if (!known) throw refuse('AiSensy has no campaign by that name. Pick another, or create it first.');
  if (!is(status, 'LIVE')) throw refuse(`AiSensy says that campaign is ${status || 'not live'}. Only a live one can be sent.`);
  if (template && !is(template.status, 'APPROVED')) throw refuse(`Meta has not approved its template. It is ${template.status}.`);
}

/** The template a campaign sends, checked against what it needs: each requirement is settled once, before a message is paid for. */
export async function assertReady(doc: WhatsappMessage): Promise<ResolvedCampaign> {
  if (!(await isAisensyConfigured())) throw bad('Add the AiSensy API key in the Tech portal before sending');
  if (!doc.wa_campaign_name) throw bad('Pick the AiSensy campaign to send', 'wa_campaign_name');
  if (doc.template_params.some((param) => !param)) throw bad('Fill every template parameter before sending', 'template_params');
  const resolved = await resolveCampaign(doc.wa_campaign_name);
  assertSendable(resolved);
  await assertButtons(doc.buttons, resolved);
  // A button of ours is filled per person, so it has no value yet; it does have one to check with.
  const buttons = doc.buttons.map((button) => ({ index: button.index, value: button.url ? 'code' : button.value }));
  sendExtras(resolved, { template_params: doc.template_params, media: doc.media, buttons });
  return resolved;
}

/** Whether the wallet can pay for it, when the settings say it must. */
async function assertWallet(estimate: Estimate): Promise<void> {
  const { whatsapp_block_low_wallet } = await campaignSettings();
  if (whatsapp_block_low_wallet && estimate.enough === false) {
    throw bad(`The AiSensy wallet has ${estimate.currency}${estimate.wallet.balance} and this campaign costs about ${estimate.currency}${estimate.total}. Add credit first.`);
  }
}

/** Hand a campaign to the engine, now or for a time. Nothing is sent here, and nothing is paid for that the wallet cannot cover. */
export async function launchWhatsappCampaign(campaignId: string, at: Date | null): Promise<WaCampaignDoc> {
  const doc = await whatsappCampaignById(campaignId);
  const resolved = await assertReady(doc);
  const plan = await planWhatsapp(doc);
  if (plan.send.length === 0) throw bad('Nobody in this audience can be reached on WhatsApp', 'audience');
  const now = new Date();
  const later = at !== null && at > now;
  if (!later) await assertWallet(await estimateCost(plan.send.length, resolved.template_category, true));
  const start = later ? { status: 'SCHEDULED' as const, scheduled_at: at, started_at: null, prepared_at: null, error: null } : { ...startFields(now, null), scheduled_at: null };
  const launched = await WaCampaignModel.findOneAndUpdate(
    { _id: doc._id, status: { $in: EDITABLE } },
    {
      $set: {
        ...start,
        template_name: resolved.template_name,
        template_category: resolved.template_category,
        // Frozen: a later price change must not rewrite what this one cost.
        msg_rate: resolved.msg_rate,
        media: doc.media ?? resolved.media,
        series_id: doc.repeat_every_days > 0 ? doc.series_id || doc.campaign_id : '',
        audience_snapshot: await audienceSnapshot(whatsappAudience(doc)),
        utm: (await campaignSettings()).utm_enabled ? utmFor('WHATSAPP', doc.name, doc.campaign_id) : null,
      },
    },
    { new: true }
  );
  if (!launched) throw bad('That campaign has already started');
  return launched;
}

/** Try the people it did not reach again, read as they are now. */
export async function retryWhatsappCampaign(doc: WaCampaignDoc): Promise<WaCampaignDoc> {
  if (!(await isAisensyConfigured())) throw bad('Add the AiSensy API key in the Tech portal before sending');
  await assertListSendable(doc.audience_list_id);
  if ((await requeueUnreached(doc)) === 0) throw bad('Nothing to retry: nobody it did not reach can be reached now');
  const now = new Date();
  const restarted = await WaCampaignModel.findOneAndUpdate({ _id: doc._id }, { $set: startFields(now, doc.prepared_at ?? now) }, { new: true });
  return restarted ?? doc;
}

/** What a campaign is about to cost, before it is launched. */
export async function estimateWhatsapp(waCampaignName: string, messages: number): Promise<Estimate & { template_name: string }> {
  const resolved = await resolveCampaign(waCampaignName.trim());
  return { ...(await estimateCost(Math.max(0, messages), resolved.template_category)), template_name: resolved.template_name };
}
