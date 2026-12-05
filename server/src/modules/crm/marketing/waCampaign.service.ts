import crypto from 'node:crypto';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import type { Actor } from '@modules/platform/whatsapp/delivery/delivery.actor';
import { isAisensyConfigured } from '@modules/platform/aisensy/aisensy.gateway';
import { cancelMessages } from './campaigns/campaignMessages';
import { CampaignEventModel } from './campaigns/campaignEvent.model';
import { peopleOf } from './campaigns/campaignPeople';
import { whatsappPlan } from './campaigns/reach/whatsapp.reach';
import { audienceOf, startFields, whatsappEngine } from './campaigns/whatsapp/whatsapp.engine';
import { LinkCodeModel } from './campaigns/whatsapp/whatsapp.links';
import { retryWhatsappCampaign } from './campaigns/whatsapp/whatsapp.service';
import {
  recordManualSend,
  WA_MANUAL_EVENT_KEY,
} from '@modules/platform/whatsapp/whatsapp.manualLog';
import {
  isProjectApiConfigured,
  listCampaigns,
  listTemplates,
} from '@modules/platform/aisensy/aisensy.project';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import {
  WaCampaignModel,
  WA_CAMPAIGN_AUDIENCES,
  type WaCampaignAudience,
  type WaCampaignDoc,
} from './waCampaign.model';
import { getWaPricing, WaPricingModel, type IWaPricing } from './waPricing.model';
import { resolveCampaign, sendExtras } from './waCampaign.template';
import { waDashboard, type WaDashboardRange } from './waCampaign.dashboard';
import { WaCampaignNameModel } from './waCampaignName.model';
import { maskPhone } from './crmAudience/crmAudience.contact';
import { WaCampaignRecipientModel } from './waCampaignRecipient.model';
import { marketingWeeklyCap } from './waMarketingCap';
import {
  assertKnownTokens,
  searchReachableUsers,
  CAMPAIGN_VARIABLES,
  type RecipientScope,
} from './waCampaign.recipients';

const badInput = (msg: string) => new GraphQLError(msg, { extensions: { code: 'BAD_USER_INPUT' } });
const notFound = () => new GraphQLError('Campaign not found', { extensions: { code: 'NOT_FOUND' } });

const str = (v: unknown) => String(v ?? '').trim();
const digitsOnly = (v: unknown) => str(v).replaceAll(/\D/g, '');
const iso = (d?: Date | null) => (d ? d.toISOString() : null);

/** What a send cost: the rate it froze times the messages that actually went
 * out. Skipped and failed people were never billed, so they never count. */
const costOf = (doc: any) => Number(doc.msg_rate ?? 0) * Number(doc.sent_count ?? 0);

/** This API has no word for a pause: the campaign is still going. */
const statusOf = (doc: any) => (doc.status === 'PAUSED' ? 'SENDING' : doc.status);

const toPub = (doc: any) => ({
  campaign_id: doc.campaign_id,
  name: doc.name,
  wa_campaign_name: doc.wa_campaign_name,
  audience: doc.audience,
  audience_list_id: doc.audience_list_id ? String(doc.audience_list_id) : null,
  user_ids: (doc.user_ids ?? []).map(String),
  contacts: (doc.contacts ?? []).map((contact: any) => ({
    name: contact.name ?? '',
    extension: contact.extension ?? '',
    number: contact.number ?? '',
  })),
  template_name: doc.template_name ?? '',
  template_category: doc.template_category ?? '',
  msg_rate: Number(doc.msg_rate ?? 0),
  cost: costOf(doc),
  template_params: doc.template_params ?? [],
  media: doc.media?.url ? { url: doc.media.url, filename: doc.media.filename ?? '' } : null,
  buttons: (doc.buttons ?? []).map((button: any) => ({
    index: button.index,
    // A button of ours has each person's own code for a value; here it is the page it opens.
    value: button.value || button.url || '',
  })),
  status: statusOf(doc),
  scheduled_at: iso(doc.scheduled_at),
  repeat_every_days: Number(doc.repeat_every_days ?? 0),
  series_id: doc.series_id ?? '',
  recipient_count: doc.recipient_count,
  sent_count: doc.sent_count,
  failed_count: doc.failed_count,
  skipped_count: doc.skipped_count,
  error: doc.error ?? null,
  sent_at: iso(doc.sent_at),
  created_at: iso(doc.created_at),
  updated_at: iso(doc.updated_at),
});

const toNameOption = (doc: any) => ({
  id: String(doc._id),
  name: doc.name,
  description: doc.description ?? '',
});

const toPricing = (doc: IWaPricing) => ({
  marketing_per_msg: Number(doc.marketing_per_msg ?? 0),
  utility_per_msg: Number(doc.utility_per_msg ?? 0),
  authentication_per_msg: Number(doc.authentication_per_msg ?? 0),
  service_per_msg: Number(doc.service_per_msg ?? 0),
  currency_symbol: doc.currency_symbol ?? '₹',
  marketing_weekly_cap: Number(doc.marketing_weekly_cap ?? 0),
});

/** A rate is money per message: a real number, never negative. A typo that
 * saves a negative rate would turn a bill into a credit. */
function rate(value: unknown, label: string): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw badInput(`${label} rate must be zero or more`);
  }
  return amount;
}

/** Allowlists for the shared table engine (waCampaignsTable — DUNCIT TABLE CONTRACT v1). */
const WA_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'wa_campaign_name'],
  sortFields: {
    name: 'name',
    wa_campaign_name: 'wa_campaign_name',
    audience: 'audience',
    status: 'status',
    template_category: 'template_category',
    recipient_count: 'recipient_count',
    sent_count: 'sent_count',
    failed_count: 'failed_count',
    sent_at: 'sent_at',
    created_at: 'created_at',
  },
  filterFields: {
    audience: { type: 'enum' },
    status: { type: 'enum' },
    template_category: { type: 'enum' },
    sent_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** Allowlists for the recipient table inside a campaign's detail view. */
const RECIPIENT_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'destination', 'reason', 'submitted_message_id'],
  sortFields: {
    name: 'name',
    destination: 'destination',
    status: 'status',
    reason: 'reason',
    template_params: 'template_params',
    submitted_message_id: 'submitted_message_id',
    attempts: 'attempts',
    created_at: 'created_at',
  },
  filterFields: {
    name: { type: 'string' },
    status: { type: 'enum' },
    reason: { type: 'string' },
    template_params: { type: 'string' },
    submitted_message_id: { type: 'string' },
    attempts: { type: 'number' },
    created_at: { type: 'date' },
  },
  // Send order — the run reads top to bottom the way it happened.
  defaultSort: { created_at: 1 },
};

/** The same table for a seat that does not see a lead's number: it cannot be looked up by one either. */
const MASKED_RECIPIENT_TABLE_CONFIG: TableEntityConfig = {
  ...RECIPIENT_TABLE_CONFIG,
  searchFields: RECIPIENT_TABLE_CONFIG.searchFields.filter((field) => field !== 'destination'),
  sortFields: Object.fromEntries(Object.entries(RECIPIENT_TABLE_CONFIG.sortFields).filter(([field]) => field !== 'destination')),
};

/** This API lists what happened, not who is still waiting: it has no word for that. */
const SETTLED = { status: { $in: ['SENT', 'SKIPPED', 'FAILED'] } };

/** The number a row went to, hidden when it is a lead's and the reader may not read the CRM. */
const destinationOf = (row: any, full: boolean): string =>
  row.lead_id && !full ? maskPhone(row.destination ?? '') : (row.destination ?? '');

const toRecipient = (doc: any, full: boolean) => ({
  id: String(doc._id),
  name: doc.name ?? '',
  destination: destinationOf(doc, full),
  status: doc.status,
  reason: doc.reason ?? '',
  submitted_message_id: doc.submitted_message_id ?? '',
  template_params: doc.template_params ?? [],
  attempts: doc.attempts ?? 1,
  created_at: iso(doc.created_at),
  updated_at: iso(doc.updated_at),
});

/** RFC 4180: quote every field and double the quotes inside it. A reason like
 * `AiSensy error: "Unauthorized", retry` must not split a row. */
const csvCell = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;

const CSV_HEADER = [
  'Name',
  'Destination',
  'Status',
  'Reason',
  'Template params',
  'AiSensy message id',
  'Attempts',
  'At',
];

interface ManualContactInput {
  name?: string | null;
  extension?: string | null;
  number?: string | null;
}

interface SendInput {
  name?: string | null;
  wa_campaign_name?: string | null;
  audience?: WaCampaignAudience | null;
  audience_list_id?: string | null;
  /** SPECIFIC_USERS — the accounts picked in the portal. */
  user_ids?: (string | null)[] | null;
  /** MANUAL_NUMBERS — numbers typed in, which may belong to no account. */
  contacts?: (ManualContactInput | null)[] | null;
  template_params?: (string | null)[] | null;
  /** The header asset, for a template whose header is IMAGE, VIDEO or FILE.
   * Left out, the campaign's own asset is used. */
  media?: { url?: string | null; filename?: string | null } | null;
  /** Values for CTA buttons whose link carries a {{n}}, by button position. */
  buttons?: ({ index?: number | null; value?: string | null } | null)[] | null;
  /** ISO time to send at. Absent, or already past, means send now. */
  scheduled_at?: string | null;
  /** Days between runs of a recurring campaign; 0 or absent sends once. */
  repeat_every_days?: number | null;
}

/** A repeat is whole days, 0 (once) to 90, and only for an audience LIST —
 * the one audience that changes between runs. */
function repeatDays(input: SendInput, audience: string): number {
  const every = Math.floor(Number(input.repeat_every_days ?? 0));
  if (!Number.isFinite(every) || every < 0 || every > 90) {
    throw badInput('Repeat every must be a whole number of days from 0 to 90');
  }
  if (every > 0 && audience !== 'AUDIENCE_LIST') {
    throw badInput('Only a campaign sent to an audience list can repeat');
  }
  return every;
}

/** The send time, or null for "now". A time that has already passed is not an
 * error — it just means now, the same as leaving it out. */
function parseSchedule(raw?: string | null): Date | null {
  const value = str(raw);
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw badInput('That schedule date is not a real date');
  return date.getTime() > Date.now() ? date : null;
}

const AUDIENCES = new Set<string>(WA_CAMPAIGN_AUDIENCES);

/** Who this send goes to, checked against the kind it claims to be. Each kind
 * carries exactly one thing, so the stored document can never say "these users"
 * and "this list" at the same time. */
function validateScope(input: SendInput) {
  const audience = (
    AUDIENCES.has(String(input.audience)) ? input.audience : 'ALL_USERS'
  ) as WaCampaignAudience;
  const audienceListId = str(input.audience_list_id);
  if (audience === 'AUDIENCE_LIST' && !Types.ObjectId.isValid(audienceListId)) {
    throw badInput('Pick the audience list to send to');
  }
  const userIds = (input.user_ids ?? []).map(str).filter((id) => Types.ObjectId.isValid(id));
  if (audience === 'SPECIFIC_USERS' && userIds.length === 0) {
    throw badInput('Pick at least one person to send to');
  }
  const contacts = (input.contacts ?? []).map((contact) => ({
    name: str(contact?.name),
    extension: digitsOnly(contact?.extension),
    number: digitsOnly(contact?.number),
  }));
  if (audience === 'MANUAL_NUMBERS') {
    if (contacts.length === 0) throw badInput('Add at least one contact to send to');
    if (contacts.some((contact) => !contact.name || !contact.extension || !contact.number)) {
      throw badInput('Every contact needs a name, a country code and a number');
    }
  }
  return {
    audience,
    audience_list_id: audience === 'AUDIENCE_LIST' ? audienceListId : null,
    user_ids: audience === 'SPECIFIC_USERS' ? userIds : [],
    contacts: audience === 'MANUAL_NUMBERS' ? contacts : [],
  };
}

/**
 * Validate what the portal sent.
 *
 * The campaign name has to be one somebody vouched for: either AiSensy itself
 * returned it, or it is on the saved list. AiSensy's own answer wins where it
 * exists — the saved list was only ever a stand-in for a catalogue the send
 * key cannot read, and a name that is on neither fails every message in the
 * send, one at a time.
 */
async function validateSendInput(input: SendInput) {
  const name = str(input.name);
  if (name.length < 3) throw badInput('Give this campaign a name of at least 3 characters');
  const waCampaignName = str(input.wa_campaign_name);
  const resolved = await resolveCampaign(waCampaignName);
  if (!resolved.known && !(await WaCampaignNameModel.findOne({ name: waCampaignName }))) {
    throw badInput('AiSensy has no campaign by that name — pick one, or add the name under Settings');
  }
  const templateParams = (input.template_params ?? []).map(str);
  if (templateParams.some((param) => !param)) {
    throw badInput('Fill every template parameter before sending');
  }
  assertKnownTokens(templateParams);
  return {
    name,
    wa_campaign_name: waCampaignName,
    ...validateScope(input),
    template_name: resolved.template_name,
    template_category: resolved.template_category,
    msg_rate: resolved.msg_rate,
    template_params: templateParams,
    // Checked against the live template, and frozen onto the document: the
    // asset a campaign carries can be swapped in the AiSensy console, and a
    // past send must keep saying what it actually sent.
    ...sendExtras(resolved, {
      template_params: templateParams,
      media: input.media,
      buttons: input.buttons,
    }),
    scheduled_at: parseSchedule(input.scheduled_at),
    repeat_every_days: repeatDays(input, String(input.audience)),
  };
}

/** A cap is a whole number of messages, 0 (off) to 50. */
function weeklyCap(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > 50) {
    throw new GraphQLError('The weekly limit must be a whole number from 0 to 50', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return n;
}

/** Who a send would reach, by the very plan it is made from. */
async function reachOf(audience: WaCampaignAudience, scope: RecipientScope): Promise<number> {
  const people = await peopleOf(
    audienceOf({
      audience,
      audience_list_id: (scope.audience_list_id ?? null) as WaCampaignDoc['audience_list_id'],
      user_ids: [...(scope.user_ids ?? [])] as WaCampaignDoc['user_ids'],
      contacts: [...(scope.contacts ?? [])],
    })
  );
  const plan = await whatsappPlan(people, { isExcluded: () => false, cap: await marketingWeeklyCap() });
  return plan.send.length;
}

export const waCampaignService = {
  /** Whether the Tech portal's AiSensy API key is in place — the portal warns
   * instead of letting a send fail once per recipient. */
  configured: () => isAisensyConfigured(),

  variables: () => CAMPAIGN_VARIABLES.map(({ name, description }) => ({ name, description })),

  /** The AiSensy side, read live through the Project API — never stored here,
   * so what the console shows is what AiSensy has right now. */
  projectConfigured: () => isProjectApiConfigured(),
  aisensyCampaigns: () => listCampaigns(),
  aisensyTemplates: () => listTemplates(),

  async names() {
    const docs = await WaCampaignNameModel.find().sort({ name: 1 }).exec();
    return docs.map(toNameOption);
  },

  async createName(input: { name?: string | null; description?: string | null }, userId?: string | null) {
    const name = str(input.name);
    if (!name) throw badInput('Campaign name is required');
    const existing = await WaCampaignNameModel.findOne({ name });
    if (existing) throw badInput(`"${name}" is already in the list`);
    const doc = await WaCampaignNameModel.create({
      name,
      description: str(input.description),
      created_by: userId ?? null,
    });
    return toNameOption(doc);
  },

  async removeName(id: string) {
    const doc = await WaCampaignNameModel.findByIdAndDelete(id);
    if (!doc) throw new GraphQLError('Campaign name not found', { extensions: { code: 'NOT_FOUND' } });
    return true;
  },

  /** How many messages this send would actually produce, for every kind of
   * recipient list — one answer, so the portal never counts for itself. */
  reach: (audience: WaCampaignAudience, scope: RecipientScope) => reachOf(audience, scope),

  /** The accounts a "send to these people" picker offers. */
  userSearch: (search: string) => searchReachableUsers(str(search)),

  /** What WhatsApp cost and reached over a window. */
  dashboard: (range: WaDashboardRange) => waDashboard(range),

  /** What a message costs, by category. */
  async pricing() {
    return toPricing(await getWaPricing());
  },

  /**
   * Change the rate card. It applies to sends made from now on: every campaign
   * froze its own rate when it was created, which is what keeps a past send's
   * cost from moving under a price change.
   */
  async updatePricing(input: Record<string, unknown>) {
    const rates = {
      marketing_per_msg: rate(input.marketing_per_msg, 'Marketing'),
      utility_per_msg: rate(input.utility_per_msg, 'Utility'),
      authentication_per_msg: rate(input.authentication_per_msg, 'Authentication'),
      service_per_msg: rate(input.service_per_msg, 'Service'),
      currency_symbol: str(input.currency_symbol) || '₹',
      ...(input.marketing_weekly_cap == null ? {} : { marketing_weekly_cap: weeklyCap(input.marketing_weekly_cap) }),
      rates_source: 'MANUAL',
      rates_updated_at: new Date(),
    };
    const doc = await WaPricingModel.findOneAndUpdate(
      { singleton_key: 'whatsapp' },
      { $set: rates },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).exec();
    return toPricing(doc as IWaPricing);
  },

  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<any>(
      WaCampaignModel,
      // Drafts are written and kept on the Marketing console's campaign screens.
      { status: { $ne: 'DRAFT' } },
      input,
      WA_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async byId(campaignId: string) {
    const doc = await WaCampaignModel.findOne({ campaign_id: campaignId, status: { $ne: 'DRAFT' } }).exec();
    if (!doc) throw notFound();
    return toPub(doc);
  },

  /**
   * The whole recipient list as CSV — every row, not the page the table is
   * showing. Built here rather than in the browser because the table engine
   * caps a page at 100 and a send is not: paging a 20,000-person campaign
   * through the client to make a spreadsheet is 200 round trips for one file.
   */
  async recipientsCsv(campaignId: string, full = true) {
    const rows = await WaCampaignRecipientModel.find({ campaign_id: campaignId, ...SETTLED })
      .sort({ created_at: 1 })
      .lean()
      .exec();
    const lines = rows.map((row: any) =>
      [
        row.name,
        destinationOf(row, full),
        row.status,
        row.reason,
        (row.template_params ?? []).join(' | '),
        row.submitted_message_id,
        row.attempts ?? 1,
        iso(row.created_at),
      ]
        .map(csvCell)
        .join(',')
    );
    return [CSV_HEADER.map(csvCell).join(','), ...lines].join('\n');
  },

  /** Who the send reached and who it did not, one row per person. */
  async recipients(campaignId: string, input?: TableQueryInput | null, full = true) {
    const { docs, total, page, page_size } = await runTableQuery<any>(
      WaCampaignRecipientModel,
      { campaign_id: campaignId, ...SETTLED },
      input,
      full ? RECIPIENT_TABLE_CONFIG : MASKED_RECIPIENT_TABLE_CONFIG
    );
    return { rows: docs.map((row) => toRecipient(row, full)), total, page, page_size };
  },

  /** Whether this campaign goes, or went, to CRM leads — who may work with it depends on that. */
  async wentToLeads(campaignId: string): Promise<boolean> {
    const doc = await WaCampaignModel.findOne({ campaign_id: campaignId }).select('audience_list_id').lean<{ audience_list_id?: Types.ObjectId | null }>();
    const { audienceListService } = await import('./audienceList.service');
    if (doc?.audience_list_id && (await audienceListService.kindOf(doc.audience_list_id.toHexString())) === 'CRM') return true;
    // The list may be gone since: the rows still say who they were.
    return Boolean(await WaCampaignRecipientModel.exists({ campaign_id: campaignId, lead_id: { $ne: null } }));
  },

  /**
   * Start a send. The document is returned as soon as it exists and the walk
   * continues in the background: a WhatsApp campaign is one HTTP call per
   * recipient, so waiting for it would hold the request open for minutes.
   */
  async send(input: SendInput, userId?: string | null) {
    if (!(await isAisensyConfigured())) {
      throw badInput('Add the AiSensy API key in the Tech portal before sending');
    }
    const payload = await validateSendInput(input);
    const campaignId = crypto.randomUUID();
    const start = payload.scheduled_at ? { status: 'SCHEDULED' } : startFields(new Date(), null);
    const doc = await WaCampaignModel.create({
      ...payload,
      ...start,
      campaign_id: campaignId,
      series_id: payload.repeat_every_days > 0 ? campaignId : '',
      created_by: userId ?? null,
    });
    return toPub(doc);
  },

  /**
   * Re-attempt only the people this campaign did not reach. Not a new campaign:
   * the audience is not re-resolved, so a retry can only ever touch people the
   * original send already walked over.
   */
  async retry(campaignId: string) {
    if (!(await isAisensyConfigured())) {
      throw badInput('Add the AiSensy API key in the Tech portal before sending');
    }
    const doc = await WaCampaignModel.findOne({ campaign_id: campaignId }).exec();
    if (!doc) throw notFound();
    if (statusOf(doc) === 'SENDING') {
      throw badInput('That campaign is sending right now — wait for it to finish');
    }
    if (doc.status === 'SCHEDULED' || doc.status === 'DRAFT') throw badInput('That campaign has not run yet');
    return toPub(await retryWhatsappCampaign(doc));
  },

  /**
   * One message to one number — the check a marketer makes before pointing a
   * template at an audience. Goes through the same send path as a campaign, so
   * a template that passes here is the template a campaign will send: the same
   * template checks run, and the campaign's own asset fills in the same way.
   */
  async testSend(input: any, actor: Actor | null = null) {
    const templateParams = (input.template_params ?? []).map(str);
    const resolved = await resolveCampaign(str(input.wa_campaign_name));
    const extras = sendExtras(resolved, {
      template_params: templateParams,
      media: input.media,
      buttons: input.buttons,
    });
    // A test is a REAL WhatsApp message and is billed like any other, so it is
    // filed in the same log — sent or rejected. It used to go out through
    // `aisensyService.send` and leave no trace, which is why "I sent a test and
    // nothing arrived" had no answer anywhere in the console.
    const startedAt = Date.now();
    const log = (reason: string, submitted_message_id: string) =>
      recordManualSend({
        key: WA_MANUAL_EVENT_KEY,
        campaign: str(input.wa_campaign_name),
        destination: str(input.destination),
        template_category: resolved.template_category,
        msg_rate: resolved.msg_rate,
        params: templateParams,
        media: extras.media,
        buttons: extras.buttons,
        submitted_message_id,
        reason,
        duration_ms: Date.now() - startedAt,
        initiated_by: actor,
      });
    try {
      const result = await aisensyService.send({
        campaign_name: input.wa_campaign_name,
        destination: input.destination,
        user_name: input.user_name,
        template_params: templateParams,
        ...extras,
      });
      const log_id = await log('', result.submitted_message_id);
      // Accepted is not delivered: the log row is where delivery is followed from here.
      return { ...result, log_id, delivery_status: 'SUBMITTED' };
    } catch (error) {
      // Filed, then re-thrown: the dialog still shows AiSensy's own sentence,
      // and the row is what says the attempt happened at all.
      await log(error instanceof Error ? error.message : 'AiSensy rejected the message', '');
      throw error;
    }
  },

  /** Call off a send that has not started. Only SCHEDULED can be cancelled —
   * once messages are going out there is nothing to call off. */
  async cancel(campaignId: string) {
    const doc = await WaCampaignModel.findOne({ campaign_id: campaignId }).exec();
    if (!doc) throw notFound();
    if (doc.status !== 'SCHEDULED') throw badInput('Only a scheduled campaign can be cancelled');
    await cancelMessages(whatsappEngine, campaignId);
    return waCampaignService.byId(campaignId);
  },

  async remove(campaignId: string) {
    const doc = await WaCampaignModel.findOne({ campaign_id: campaignId }).exec();
    if (!doc) throw notFound();
    if (statusOf(doc) === 'SENDING') {
      throw badInput('That campaign is sending right now — wait for it to finish');
    }
    await doc.deleteOne();
    // What was kept about its recipients exists only for this campaign — it goes with it.
    await Promise.all([
      WaCampaignRecipientModel.deleteMany({ campaign_id: campaignId }),
      LinkCodeModel.deleteMany({ campaign_id: campaignId }),
      CampaignEventModel.deleteMany({ campaign_id: campaignId }),
    ]);
    return true;
  },
};
