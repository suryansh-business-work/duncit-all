import type { AisensyCampaign, AisensyTemplate } from '@modules/platform/aisensy/aisensy.project';
import type { AisensyWallet, CampaignBill } from '@modules/platform/aisensy/aisensy.insights';
import { saveWhatsappCampaign, type WhatsappCampaignInput } from '../whatsapp/whatsapp.service';

/** What the WhatsApp campaign suites share: AiSensy's catalogue and wallet as it would answer, and a campaign to send. */

/** Where a campaign's short addresses start when nothing is configured. */
export const BASE = 'https://server.duncit.com/t/w/';

export const aisensyCampaign = (over: Partial<AisensyCampaign> = {}): AisensyCampaign => ({
  id: 'as1',
  name: 'diwali_offer',
  status: 'LIVE',
  template_name: 'diwali_tpl',
  type: 'API',
  media_url: '',
  media_filename: '',
  ...over,
});

export const aisensyTemplate = (over: Partial<AisensyTemplate> = {}): AisensyTemplate => ({
  id: 'tpl_1',
  name: 'diwali_tpl',
  status: 'APPROVED',
  category: 'MARKETING',
  language: 'en',
  body: 'Hi {{1}}, look: {{2}}',
  param_count: 2,
  header: '',
  header_format: '',
  needs_media: false,
  footer: '',
  buttons: [],
  cta_buttons: [],
  rejected_reason: '',
  quality: '',
  ...over,
});

/** A button whose link ends in a variable, and whether that link is one of ours. */
export const cta = (url: string, url_param = 2, text = 'Open') => ({ type: 'URL', text, url, url_param });

export const wallet = (over: Partial<AisensyWallet> = {}): AisensyWallet => ({
  balance: 1_000,
  currency: 'INR',
  tier: 'TIER_1K',
  template_limit: '',
  quality: 'GREEN',
  status: 'CONNECTED',
  plan: 'PRO',
  plan_renews_on: '2026-12-01',
  active_users: 10,
  active_users_quota: 100,
  number: '919999999999',
  name: 'Duncit',
  ...over,
});

/** AiSensy's bill for a campaign: messages and credit by the country they went to. */
export const bill = (...countries: CampaignBill['countries']): CampaignBill => ({
  messages: countries.reduce((total, country) => total + country.messages, 0),
  credit: countries.reduce((total, country) => total + country.credit, 0),
  countries,
  conversations: [],
});

export const whatsappInput = (over: Partial<WhatsappCampaignInput> = {}): WhatsappCampaignInput => ({
  name: 'Diwali blast',
  audience: { kind: 'ALL_USERS' },
  wa_campaign_name: 'diwali_offer',
  template_params: ['{{first_name}}', 'https://duncit.com/diwali'],
  ...over,
});

export const draftWhatsapp = (over: Partial<WhatsappCampaignInput> = {}) => saveWhatsappCampaign(whatsappInput(over), null);
