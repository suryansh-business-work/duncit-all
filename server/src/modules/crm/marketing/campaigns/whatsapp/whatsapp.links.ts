import crypto from 'node:crypto';
import { Schema, model, type Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { inSequence } from '@utils/in-sequence';
import { trimTrailingSlash } from '@utils/url';
import type { AisensyTemplate } from '@modules/platform/aisensy/aisensy.project';
import type { WaCampaignButton, WaCampaignDoc, WaTrackedLink } from '../../waCampaign.model';
import { withFallbacks } from '../../waCampaign.recipients';
import { linksIn, swapLinks } from '../campaignText';

/**
 * A WhatsApp message's links, made each person's own: a short address of ours
 * that says who followed it and goes on to the real one. WhatsApp has no pixel
 * and no redirect of its own, so this is the only way to know.
 */

export interface LinkCode {
  code: string;
  campaign_id: string;
  recipient_id: Types.ObjectId;
  link_index: number;
  url: string;
  created_at: Date;
}

const schema = new Schema<LinkCode>(
  {
    code: { type: String, required: true, unique: true },
    campaign_id: { type: String, required: true },
    recipient_id: { type: Schema.Types.ObjectId, required: true },
    link_index: { type: Number, required: true },
    url: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, collection: 'campaign_link_codes' }
);

// A retry sends the same person the same address.
schema.index({ recipient_id: 1, link_index: 1 }, { unique: true });
schema.index({ campaign_id: 1 });

export const LinkCodeModel = model<LinkCode>('CampaignLinkCode', schema);

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const CODE_LENGTH = 10;

const newCode = (): string => Array.from({ length: CODE_LENGTH }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

/** One person's code for one link: the one they have, or a new one. */
export async function codeFor(campaign_id: string, recipient_id: Types.ObjectId, link_index: number, url: string): Promise<string> {
  const doc = await LinkCodeModel.findOneAndUpdate(
    { recipient_id, link_index },
    { $setOnInsert: { code: newCode(), campaign_id, url } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean<LinkCode>();
  return doc.code;
}

/** Where our short addresses start: what a template's button must point at for its clicks to be each person's. */
export async function trackedBase(): Promise<string> {
  const { serverUrl } = await getUrlConfigs();
  return `${trimTrailingSlash(serverUrl)}/t/w/`;
}

/** The link a template's button has been given, when it is one of ours. */
export const isOurButton = (template: AisensyTemplate | null, index: number, base: string): boolean => {
  const button = template?.cta_buttons[index];
  return Boolean(button && button.url_param > 0 && button.url.startsWith(base));
};

/** Every link a campaign's messages carry: in the text, on a button of ours, and on the fixed buttons AiSensy counts. */
export function linkTable(params: readonly string[], buttons: readonly WaCampaignButton[], template: AisensyTemplate | null): WaTrackedLink[] {
  const texts = [...new Set(params.flatMap((param) => linksIn(withFallbacks(param))))].map((url) => ({ url, kind: 'TEXT' as const, click_count: 0 }));
  const own = buttons.filter((button) => button.url).map((button) => ({ url: button.url, kind: 'BUTTON' as const, click_count: 0 }));
  const fixed = (template?.cta_buttons ?? [])
    .filter((button) => button.type === 'URL' && button.url && button.url_param === 0)
    .map((button) => ({ url: button.url, kind: 'CTA' as const, click_count: 0 }));
  return [...texts, ...own, ...fixed];
}

const indexOf = (doc: Pick<WaCampaignDoc, 'tracked_links'>, kind: WaTrackedLink['kind'], url: string): number =>
  doc.tracked_links.findIndex((link) => link.kind === kind && link.url === url);

type LinkedCampaign = Pick<WaCampaignDoc, 'campaign_id' | 'tracked_links' | 'buttons'>;

/** A message's filled variables with each address swapped for this person's own. */
export async function personalParams(doc: LinkedCampaign, recipientId: Types.ObjectId, params: readonly string[]): Promise<string[]> {
  const base = await trackedBase();
  const own = new Map<string, string>();
  await inSequence([...new Set(params.flatMap(linksIn))], async (url) => {
    const index = indexOf(doc, 'TEXT', url);
    // One a variable brought in is not the campaign's to count.
    if (index >= 0) own.set(url, `${base}${await codeFor(doc.campaign_id, recipientId, index, url)}`);
  });
  return params.map((param) => swapLinks(param, (url) => own.get(url) ?? url));
}

/** The buttons' values: a button of ours carries this person's code, any other what was typed. */
export const personalButtons = (doc: LinkedCampaign, recipientId: Types.ObjectId): Promise<{ index: number; value: string }[]> =>
  inSequence(doc.buttons, async (button) => {
    const index = button.url ? indexOf(doc, 'BUTTON', button.url) : -1;
    const value = index >= 0 ? await codeFor(doc.campaign_id, recipientId, index, button.url) : button.value;
    return { index: button.index, value };
  });
