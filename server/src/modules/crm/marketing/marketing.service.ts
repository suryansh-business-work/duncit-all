import crypto from 'node:crypto';
import { z } from 'zod';
import { GraphQLError } from 'graphql';
import { MarketingCampaignModel, type IMarketingCampaign } from './marketing.model';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from './emailCampaignRecipient.model';
import { maskEmail } from './crmAudience/crmAudience.contact';
import { CampaignEventModel } from './campaigns/campaignEvent.model';
import { CAMPAIGN_VARIABLES, campaignVars, previewCards, renderCampaign } from './campaigns/email/email.render';
import { launchEmail, retryEmail } from './campaigns/email/email.service';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { bool, filled, maxLen, messagesOf, minLen, mixed, obj, shape, str, trim } from '@utils/zod-fields';

const CHANNELS = ['EMAIL'] as const;
const AUDIENCES = ['ALL_USERS', 'NEWSLETTER_SUBSCRIBERS', 'AUDIENCE_LIST'] as const;
const CARD_TYPES = ['POD', 'CLUB'] as const;

const trimmedText = (...checks: z.core.$ZodCheck<string>[]) =>
  str(z.string().check(...checks, filled()), { required: true, transforms: [trim] });
const optionalTrimmed = () => str(z.string().nullable().optional(), { transforms: [trim] });

const inputSchema = obj(
  shape({
    name: trimmedText(minLen(3), maxLen(120)),
    channel: mixed(z.enum(CHANNELS), { oneOf: CHANNELS, required: true }),
    audience: mixed(z.enum(AUDIENCES), { oneOf: AUDIENCES, required: true }),
    audience_list_id: optionalTrimmed(),
    subject: trimmedText(minLen(3), maxLen(180)),
    mjml: trimmedText(minLen(20)),
    card_type: mixed(z.enum(CARD_TYPES).nullable().optional(), { oneOf: CARD_TYPES }),
    card_ref_id: optionalTrimmed(),
    scheduled_at: optionalTrimmed(),
    send_now: bool(z.boolean(), { default: false }),
  })
);

const PREVIEW_KEYS = ['subject', 'mjml', 'card_type', 'card_ref_id'];

/**
 * The one problem a preview reports: fields are checked last-to-first and the
 * check stops at the first failure, so the last failing field speaks.
 */
function firstPreviewProblem(error: z.ZodError): string {
  const rank = (issue: z.core.$ZodIssue) => PREVIEW_KEYS.indexOf(String(issue.path[0]));
  const last = Math.max(...error.issues.map(rank));
  return (error.issues.find((issue) => rank(issue) === last) ?? error.issues[0]).message;
}

/** What a preview needs — the first problem is reported on its own. */
const previewSchema = obj(
  shape({
    subject: str(z.string().check(filled()), { required: true }),
    mjml: str(z.string().check(filled()), { required: true }),
    card_type: str(z.string().nullable().optional()),
    card_ref_id: str(z.string().nullable().optional()),
  })
);

/** This API's own words for the states it was not built with: still going, and over. */
const statusOf = ({ status }: IMarketingCampaign) => {
  if (status === 'PAUSED') return 'SENDING';
  return status === 'CANCELLED' ? 'FAILED' : status;
};

function toPub(doc: IMarketingCampaign) {
  return {
    campaign_id: doc.campaign_id,
    name: doc.name,
    channel: doc.channel,
    audience: doc.audience,
    audience_list_id: doc.audience_list_id ? String(doc.audience_list_id) : null,
    subject: doc.subject,
    mjml: doc.mjml,
    rendered_html: doc.rendered_html ?? null,
    card: doc.card ?? null,
    scheduled_at: doc.scheduled_at ? doc.scheduled_at.toISOString() : null,
    sent_at: doc.sent_at ? doc.sent_at.toISOString() : null,
    status: statusOf(doc),
    recipient_count: doc.recipient_count,
    open_count: doc.open_count,
    image_load_count: doc.image_load_count,
    click_count: doc.click_count,
    first_opened_at: doc.first_opened_at ? doc.first_opened_at.toISOString() : null,
    last_opened_at: doc.last_opened_at ? doc.last_opened_at.toISOString() : null,
    tracked_links: doc.tracked_links,
    tracked_images: doc.tracked_images,
    delivery: doc.delivery ?? null,
    error: doc.error ?? null,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}

async function validateInput(input: any) {
  try {
    const parsed = await inputSchema.safeParseAsync(input);
    if (!parsed.success) throw new Error(messagesOf(parsed.error).join(', '));
    const payload = parsed.data;
    if (payload.card_type && !payload.card_ref_id) throw new Error('Card selection is required');
    if (payload.audience === 'AUDIENCE_LIST' && !payload.audience_list_id) {
      throw new Error('Pick the audience list to send to');
    }
    return payload;
  } catch (e: any) {
    throw new GraphQLError(e.errors?.join(', ') || e.message || 'Invalid campaign input', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

function parseSchedule(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new GraphQLError('Schedule date is invalid', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return date;
}

/** Allowlists for the shared table engine (marketingCampaignsTable — DUNCIT TABLE CONTRACT v1). */
const MARKETING_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'subject'],
  sortFields: {
    name: 'name',
    channel: 'channel',
    audience: 'audience',
    status: 'status',
    card: 'card.title',
    recipient_count: 'recipient_count',
    open_count: 'open_count',
    click_count: 'click_count',
    scheduled_at: 'scheduled_at',
    sent_at: 'sent_at',
    created_at: 'created_at',
  },
  filterFields: {
    name: { type: 'string' },
    channel: { type: 'enum' },
    audience: { type: 'enum' },
    status: { type: 'enum' },
    card: { path: 'card.title', type: 'string' },
    recipient_count: { type: 'number' },
    open_count: { type: 'number' },
    click_count: { type: 'number' },
    scheduled_at: { type: 'date' },
    sent_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

const RECIPIENT_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name'],
  sortFields: {
    name: 'name',
    lead_type: 'lead_type',
    status: 'status',
    opened_at: 'opened_at',
    clicked_at: 'clicked_at',
    created_at: 'created_at',
  },
  filterFields: {
    name: { type: 'string' },
    lead_type: { type: 'enum' },
    status: { type: 'enum' },
    opened_at: { type: 'date' },
    clicked_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const marketingService = {
  async list() {
    const docs = await MarketingCampaignModel.find().sort({ created_at: -1 }).exec();
    return docs.map(toPub);
  },

  /** Server-side table page (search/filter/sort/paginate) for the marketingCampaignsTable query. */
  /** One campaign in full, including the rendered HTML the table rows omit —
   * a page of 25 rows has no business carrying 25 email bodies. */
  async byId(campaignId: string) {
    const doc = await MarketingCampaignModel.findOne({ campaign_id: campaignId }).exec();
    if (!doc) throw new GraphQLError('Campaign not found', { extensions: { code: 'NOT_FOUND' } });
    return toPub(doc);
  },

  /**
   * Delete a campaign, and what it kept about the people it was for.
   *
   * SENDING is refused: it is mid-flight, and the send would carry on writing
   * to a document that had been removed underneath it.
   */
  async remove(campaignId: string) {
    const doc = await MarketingCampaignModel.findOne({ campaign_id: campaignId }).exec();
    if (!doc) throw new GraphQLError('Campaign not found', { extensions: { code: 'NOT_FOUND' } });
    if (doc.status === 'SENDING') {
      throw new GraphQLError('That campaign is sending right now — wait for it to finish', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    await doc.deleteOne();
    await Promise.all([
      EmailCampaignRecipientModel.deleteMany({ campaign_id: campaignId }),
      CampaignEventModel.deleteMany({ campaign_id: campaignId }),
    ]);
    return true;
  },

  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IMarketingCampaign>(
      MarketingCampaignModel,
      {},
      input,
      MARKETING_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  /** The leads a campaign was for, as consoles from before campaignRecipientsTable ask: whoever is still waiting had no row then. */
  async recipientsTable(campaignId: string, full: boolean, input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<EmailCampaignRecipientDoc>(
      EmailCampaignRecipientModel,
      { campaign_id: campaignId, lead_id: { $ne: null }, status: { $ne: 'PENDING' } },
      input,
      RECIPIENT_TABLE_CONFIG
    );
    return {
      rows: docs.map((row) => ({
        id: String(row._id),
        name: row.name,
        email: full ? row.email : maskEmail(row.email),
        lead_type: row.lead_type,
        lead_id: String(row.lead_id),
        status: row.status,
        reason: row.reason || row.reason_code,
        opened_at: row.opened_at?.toISOString() ?? null,
        clicked_at: row.clicked_at?.toISOString() ?? null,
        created_at: row.created_at.toISOString(),
      })),
      total,
      page,
      page_size,
    };
  },
  previewCards,
  /** What you may write in the subject or the MJML, with a live sample of
   * what each one renders to right now. */
  async variables() {
    const values = await campaignVars(null);
    return CAMPAIGN_VARIABLES.map((variable) => ({
      name: variable.name,
      description: variable.description,
      sample: values[variable.name],
    }));
  },

  async renderPreview(input: any) {
    const parsed = await previewSchema.safeParseAsync(input);
    if (!parsed.success) throw new Error(firstPreviewProblem(parsed.error));
    const payload = parsed.data;
    const rendered = await renderCampaign(payload as any);
    return {
      subject: rendered.subject,
      html: rendered.html,
      errors: rendered.errors,
      detected_variables: rendered.detected_variables,
    };
  },
  async create(input: any, userId?: string | null) {
    const payload = await validateInput(input);
    const scheduleAt = parseSchedule(payload.scheduled_at);
    const rendered = await renderCampaign(payload as any);
    if (rendered.errors.length) {
      throw new GraphQLError(rendered.errors.join('; '), { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const doc = await MarketingCampaignModel.create({
      campaign_id: crypto.randomUUID(),
      name: payload.name,
      channel: payload.channel,
      audience: payload.audience,
      audience_list_id: payload.audience === 'AUDIENCE_LIST' ? payload.audience_list_id : null,
      subject: payload.subject,
      body: payload.mjml,
      mjml: payload.mjml,
      rendered_html: rendered.html,
      card: rendered.card,
      status: 'DRAFT',
      created_by: userId ?? null,
    });
    return toPub(await launchEmail(doc, payload.send_now ? null : scheduleAt));
  },

  /** Start a campaign, or try a failed one again. One that is going out, or has, is left as it is. */
  async send(campaignId: string) {
    const doc = await MarketingCampaignModel.findOne({ campaign_id: campaignId }).exec();
    if (!doc) throw new GraphQLError('Campaign not found', { extensions: { code: 'NOT_FOUND' } });
    if (doc.status === 'CANCELLED') {
      throw new GraphQLError('That campaign was cancelled', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (doc.status === 'DRAFT' || doc.status === 'SCHEDULED') return toPub(await launchEmail(doc, null));
    if (doc.status !== 'FAILED') return toPub(doc);
    const reached = await EmailCampaignRecipientModel.exists({ campaign_id: campaignId });
    // Nobody was written down: it failed before it began, so it begins again.
    if (reached) return toPub(await retryEmail(doc));
    doc.status = 'DRAFT';
    await doc.save();
    return toPub(await launchEmail(doc, null));
  },

  /** The list a campaign goes to, when it goes to one — who may send it depends on what the list holds. */
  async audienceListId(campaignId: string): Promise<string | null> {
    const doc = await MarketingCampaignModel.findOne({ campaign_id: campaignId }).select('audience_list_id').lean();
    return doc?.audience_list_id ? String(doc.audience_list_id) : null;
  },
};
