import {
  AISENSY_CATALOGUE,
  CREATE_AISENSY_CAMPAIGN,
  CREATE_AISENSY_TEMPLATE,
  type AisensyCampaign,
  type AisensyTemplate,
  type AisensyTemplateButton,
} from '../../../communications/src/pages/whatsapp-page/queries';
import type { CampaignRow } from '../../src/pages/campaigns/queries';
import {
  APPLY_OBSERVED_WHATSAPP_RATES,
  SAVE_WHATSAPP_CAMPAIGN,
  SEND_WHATSAPP_CAMPAIGN_TEST,
  SYNC_WHATSAPP_CAMPAIGN,
  UPDATE_WHATSAPP_RATES,
  WHATSAPP_CAMPAIGN,
  WHATSAPP_ESTIMATE,
  WHATSAPP_MESSAGE_SETUP,
  WHATSAPP_RATES,
  WHATSAPP_TRACKED_BASE,
  WHATSAPP_WALLET,
  type WhatsappCampaignContent,
  type WhatsappCampaignSource,
  type WhatsappEstimate,
  type WhatsappObservedRate,
  type WhatsappRates,
  type WhatsappVariable,
  type WhatsappWallet,
} from '../../src/pages/campaigns/whatsapp/queries';
import { answer, campaignActionMock, makeCampaign, typed, typedList, type CampaignMockOptions } from './campaigns.mock';
import { AISENSY_OBSERVED_RATES, AISENSY_WALLET } from '@duncit/whatsapp-groups';

/** WhatsApp campaigns, the AiSensy catalogue they are written on, and the wallet they are paid out of. */

/** Where our own links start. */
export const TRACKED_BASE = 'https://server.duncit.com/t/w/';

/* ── What the pages read ────────────────────────────────────────── */

export const makeAisensyCampaign = (over: Partial<AisensyCampaign> = {}): AisensyCampaign => ({
  name: 'diwali_offer',
  status: 'LIVE',
  template_name: 'diwali_tpl',
  type: 'API',
  media_url: '',
  media_filename: '',
  ...over,
});

export const makeAisensyTemplate = (over: Partial<AisensyTemplate> = {}): AisensyTemplate => ({
  id: 't1',
  name: 'diwali_tpl',
  status: 'APPROVED',
  category: 'MARKETING',
  language: 'English',
  body: 'Hi {{1}}, Diwali is at {{2}}',
  param_count: 2,
  header: '',
  header_format: '',
  needs_media: false,
  footer: '',
  buttons: [],
  cta_buttons: [],
  ...over,
});

/** A template's link button, with its {{n}} when it has one. */
export const makeLinkButton = (url: string, text = 'Book now'): AisensyTemplateButton => {
  const n = /\{\{(\d+)\}\}/.exec(url);
  return { type: 'URL', text, url, url_param: n ? Number(n[1]) : 0 };
};

/** A button whose link is one of ours. */
export const OUR_BUTTON = makeLinkButton(`${TRACKED_BASE}{{3}}`);

export const makeWallet = (over: Partial<WhatsappWallet> = {}): WhatsappWallet => ({
  configured: true,
  balance: 5_000,
  currency: 'INR',
  tier: 'TIER_1K',
  daily_limit: 1_000,
  daily_limit_state: 'LIMITED',
  quality: 'GREEN',
  status: 'CONNECTED',
  plan: 'PRO',
  plan_renews_on: '2026-12-31',
  active_users: 120,
  active_users_quota: 1_000,
  number: '919876500000',
  name: 'Duncit',
  low: false,
  low_at: 500,
  checked_at: '2026-11-30T06:00:00.000Z',
  error: '',
  ...over,
});

export const makeEstimate = (over: Partial<WhatsappEstimate> = {}): WhatsappEstimate => ({
  template_name: 'diwali_tpl',
  category: 'MARKETING',
  messages: 600,
  rate: 1.09,
  subtotal: 654,
  tax_percent: 18,
  tax: 117.72,
  total: 771.72,
  currency: '₹',
  wallet: makeWallet(),
  enough: true,
  balance_after: 4_228.28,
  over_daily_limit: false,
  ...over,
});

/** The same against a wallet that cannot pay for it. */
export const makeShortEstimate = (over: Partial<WhatsappEstimate> = {}): WhatsappEstimate =>
  makeEstimate({ wallet: makeWallet({ balance: 700 }), enough: false, balance_after: -71.72, ...over });

export const makeRates = (over: Partial<WhatsappRates> = {}): WhatsappRates => ({
  marketing_per_msg: 1.09,
  utility_per_msg: 0.145,
  authentication_per_msg: 0,
  service_per_msg: 0,
  platform_fee_per_msg: 0,
  tax_percent: 18,
  currency_symbol: '₹',
  marketing_weekly_cap: 2,
  source: 'MANUAL',
  updated_at: '2026-11-28T04:30:00.000Z',
  ...over,
});

export const makeObserved = (over: Partial<WhatsappObservedRate> = {}): WhatsappObservedRate => ({ category: 'MARKETING', messages: 200, spent: 156.92, per_message: 0.7846, ...over });

export const makeWhatsappContent = (over: Partial<WhatsappCampaignContent> = {}): WhatsappCampaignContent => ({
  wa_campaign_name: 'diwali_offer',
  template_name: 'diwali_tpl',
  template_category: 'MARKETING',
  template_params: ['{{first_name}}', 'https://duncit.com/diwali'],
  include_unnamed: false,
  media: null,
  buttons: [],
  msg_rate: 1.09,
  wallet_before: 5_000,
  billed_cost: null,
  billed_messages: 0,
  failures: [],
  repeat_every_days: 0,
  series_id: '',
  ignore_quiet: false,
  tracked: true,
  synced_at: '2026-11-30T06:00:00.000Z',
  sync_error: '',
  audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'], removed: [], forced: [] },
  people: [],
  numbers: [],
  ...over,
});

export const makeWhatsappSource = (campaign: Partial<WhatsappCampaignSource['campaign']> = {}, whatsapp: Partial<WhatsappCampaignContent> | null = {}): WhatsappCampaignSource => ({
  campaign: { id: 'c1', name: 'Diwali offer', description: 'Early booking', state: 'DRAFT', scheduled_at: null, ...campaign },
  whatsapp: whatsapp && makeWhatsappContent(whatsapp),
});

/* ── Answers ────────────────────────────────────────────────────── */

const typedWallet = (wallet: WhatsappWallet) => typed('WhatsappWallet', wallet);

const typedContent = (content: WhatsappCampaignContent) => ({
  ...typed('WhatsappCampaignContent', content),
  media: content.media && typed('AisensyMedia', content.media),
  buttons: typedList('WhatsappCampaignButton', content.buttons),
  audience: typed('CampaignAudienceChoice', content.audience),
  failures: typedList('WhatsappCampaignFailure', content.failures),
  numbers: typedList('CampaignContact', content.numbers),
});

interface CatalogueOptions extends CampaignMockOptions {
  campaigns?: AisensyCampaign[];
  templates?: AisensyTemplate[];
  configured?: boolean;
}

export const aisensyCatalogueMock = ({ campaigns = [makeAisensyCampaign()], templates = [makeAisensyTemplate()], configured = true, ...options }: CatalogueOptions = {}) =>
  answer(
    AISENSY_CATALOGUE,
    {
      aisensyProjectConfigured: configured,
      aisensyCampaigns: typedList('AisensyCampaign', campaigns),
      aisensyTemplates: templates.map((template) => ({ ...typed('AisensyTemplate', template), cta_buttons: typedList('AisensyTemplateButton', template.cta_buttons) })),
    },
    options,
  );

export const createAisensyCampaignMock = (name: string, options?: CampaignMockOptions) =>
  answer(CREATE_AISENSY_CAMPAIGN, { createAisensyCampaign: { __typename: 'AisensyCampaignDraft', name, status: 'LIVE', template_name: 'diwali_tpl' } }, options);

export const createAisensyTemplateMock = (name: string, options?: CampaignMockOptions) =>
  answer(CREATE_AISENSY_TEMPLATE, { createAisensyTemplate: { __typename: 'AisensyTemplateDraft', name, status: 'PENDING', reason: '' } }, options);

export const trackedBaseMock = (base = TRACKED_BASE, options?: CampaignMockOptions) => answer(WHATSAPP_TRACKED_BASE, { whatsappTrackedBase: base }, options);

export const VARIABLES: WhatsappVariable[] = [
  { name: 'first_name', description: 'The recipient’s first name.' },
  { name: 'city', description: 'The recipient’s city.' },
];

export const messageSetupMock = ({ hasKey = true, ...options }: CampaignMockOptions & { hasKey?: boolean } = {}) =>
  answer(WHATSAPP_MESSAGE_SETUP, { waCampaignConfigured: hasKey, waCampaignVariables: typedList('WaCampaignVariable', VARIABLES) }, options);

export const estimateMock = (estimate: WhatsappEstimate = makeEstimate(), options?: CampaignMockOptions) =>
  answer(WHATSAPP_ESTIMATE, { whatsappEstimate: { ...typed('WhatsappEstimate', estimate), wallet: typedWallet(estimate.wallet) } }, options);

export const walletMock = (wallet: WhatsappWallet = makeWallet(), options?: CampaignMockOptions) => answer(WHATSAPP_WALLET, { whatsappWallet: typedWallet(wallet) }, options);

/** The wallet card shared with Communications (`@duncit/whatsapp-groups`) asks with its own query. */
export const walletCardMock = (wallet: WhatsappWallet = makeWallet(), options?: CampaignMockOptions) => answer(AISENSY_WALLET, { whatsappWallet: typedWallet(wallet) }, options);

export const ratesMock = (rates: WhatsappRates = makeRates(), options?: CampaignMockOptions) => answer(WHATSAPP_RATES, { whatsappRates: typed('WhatsappRates', rates) }, options);

export const updateRatesMock = (rates: WhatsappRates = makeRates(), options?: CampaignMockOptions) =>
  answer(UPDATE_WHATSAPP_RATES, { updateWhatsappRates: typed('WhatsappRates', rates) }, options);

export const observedRatesMock = (rows: WhatsappObservedRate[] = [makeObserved()], options?: CampaignMockOptions) =>
  answer(AISENSY_OBSERVED_RATES, { whatsappObservedRates: typedList('WhatsappObservedRate', rows) }, options);

export const applyObservedMock = (rates: WhatsappRates = makeRates({ marketing_per_msg: 0.7846, source: 'AISENSY' }), options?: CampaignMockOptions) =>
  answer(APPLY_OBSERVED_WHATSAPP_RATES, { applyObservedWhatsappRates: typed('WhatsappRates', rates) }, options);

export const whatsappCampaignMock = (source: WhatsappCampaignSource = makeWhatsappSource(), options?: CampaignMockOptions) =>
  answer(
    WHATSAPP_CAMPAIGN,
    { campaignDetail: { __typename: 'CampaignDetail', campaign: typed('Campaign', source.campaign), whatsapp: source.whatsapp && typedContent(source.whatsapp) } },
    options,
  );

export const saveWhatsappCampaignMock = (campaign: CampaignRow = makeCampaign({ channel: 'WHATSAPP', state: 'DRAFT' }), options?: CampaignMockOptions) =>
  campaignActionMock(SAVE_WHATSAPP_CAMPAIGN, 'saveWhatsappCampaign', campaign, options);

export const sendTestMock = (sent = true, options?: CampaignMockOptions) => answer(SEND_WHATSAPP_CAMPAIGN_TEST, { sendWhatsappCampaignTest: sent }, options);

export const syncWhatsappMock = (campaign: CampaignRow = makeCampaign({ channel: 'WHATSAPP' }), options?: CampaignMockOptions) =>
  campaignActionMock(SYNC_WHATSAPP_CAMPAIGN, 'syncWhatsappCampaign', campaign, options);
