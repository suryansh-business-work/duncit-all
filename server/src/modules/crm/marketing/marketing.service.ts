import crypto from 'node:crypto';
import { z } from 'zod';
import { GraphQLError } from 'graphql';
import {
  MarketingCampaignModel,
  type IMarketingCampaign,
  type MarketingCampaignAudience,
} from './marketing.model';
import { UserModel } from '@modules/access/user/user.model';
import { NewsletterSubscriberModel } from '@modules/crm/newsletter/newsletter.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { settingsService } from '@modules/platform/settings/settings.service';
import {
  applyVars,
  detectVariables,
  renderTemplateBody,
} from '@modules/content/emailTemplate/emailTemplate.service';
import { emailPreviewVars, sendHtmlEmail } from '@services/email/email.service';
import { REF_CAMPAIGN } from '@modules/content/mailPreference/preferenceChange';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from './emailCampaignRecipient.model';
import { maskEmail } from './crmAudience/crmAudience.contact';
import { releaseFailedLeads, sendToLeads, type LeadSendCounts } from './emailCampaign.leads';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { getMailConfigs, getUrlConfigs } from '@config/url-configs';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { instrumentCampaignHtml } from './tracking.service';
import { logs } from '@observability/log';
import { appDateTime } from '@utils/app-time';
import { bool, filled, maxLen, messagesOf, minLen, mixed, obj, shape, str, trim } from '@utils/zod-fields';
import { CLUB_VISIBLE_FILTER, POD_VISIBLE_FILTER } from '@utils/hidden';

const MAX_TIMER_DELAY = 2_147_483_647;
const timers = new Map<string, NodeJS.Timeout>();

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
    status: doc.status,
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

function stripText(value?: string | null, max = 220) {
  const text = String(value || '').replaceAll(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function escapeXml(value?: string | null) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function mwebUrl(pathname: string) {
  const base =
    (await getRuntimeEnvValue('MWEB_BASE_URL')) ||
    (await getRuntimeEnvValue('PUBLIC_APP_URL')) ||
    (await getRuntimeEnvValue('PUBLIC_SITE_URL')) ||
    '';
  return base ? `${base.replace(/\/+$/, '')}${pathname}` : pathname;
}

async function podCards() {
  const pods = await PodModel.find({ is_active: true, ...POD_VISIBLE_FILTER })
    .sort({ pod_date_time: -1 })
    .limit(100)
    .lean()
    .exec();
  const clubIds = [...new Set(pods.map((pod) => String(pod.club_id)).filter(Boolean))];
  const clubs = await ClubModel.find({ _id: { $in: clubIds } }).select('club_id').lean().exec();
  const clubSlugById = new Map<string, string>(clubs.map((club: any) => [String(club._id), club.club_id]));
  return Promise.all(
    pods.map(async (pod: any) => {
      const clubSlug = clubSlugById.get(String(pod.club_id)) || '';
      return {
        id: String(pod._id),
        type: 'POD' as const,
        title: pod.pod_title,
        description: stripText(pod.pod_description),
        image_url: pod.pod_images_and_videos?.find((m: any) => m.type === 'IMAGE')?.url ?? null,
        cta_url: clubSlug ? await mwebUrl(`/club/${clubSlug}/pod/${pod.pod_id}`) : null,
        meta: appDateTime(pod.pod_date_time) || null,
      };
    })
  );
}

async function clubCards() {
  const clubs = await ClubModel.find({ is_active: true, ...CLUB_VISIBLE_FILTER })
    .sort({ club_name: 1 })
    .limit(100)
    .lean()
    .exec();
  return Promise.all(
    clubs.map(async (club: any) => ({
      id: String(club._id),
      type: 'CLUB' as const,
      title: club.club_name,
      description: stripText(club.club_description),
      image_url: club.club_feature_images_and_videos?.find((m: any) => m.type === 'IMAGE')?.url ?? null,
      cta_url: await mwebUrl(`/club/${club.club_id}`),
      meta: club.club_id,
    }))
  );
}

async function previewCards(type: 'POD' | 'CLUB') {
  return type === 'POD' ? podCards() : clubCards();
}

async function findPreviewCard(type?: 'POD' | 'CLUB' | null, refId?: string | null) {
  if (!type || !refId) return null;
  const cards = await previewCards(type);
  return cards.find((card) => card.id === refId) ?? null;
}

function cardMjml(card: Awaited<ReturnType<typeof findPreviewCard>>) {
  if (!card) return '';
  const image = card.image_url
    ? `<mj-image src="${escapeXml(card.image_url)}" alt="${escapeXml(card.title)}" border-radius="12px" />`
    : '';
  const button = card.cta_url
    ? `<mj-button href="${escapeXml(card.cta_url)}" background-color="#ff5757" border-radius="8px">View details</mj-button>`
    : '';
  return `
    <mj-section background-color="#ffffff" border-radius="14px" padding="18px">
      <mj-column>
        ${image}
        <mj-text font-size="22px" line-height="30px" font-weight="700" color="#111827">${escapeXml(card.title)}</mj-text>
        <mj-text font-size="15px" line-height="23px" color="#4b5563">${escapeXml(card.description)}</mj-text>
        ${button}
      </mj-column>
    </mj-section>
  `;
}

async function campaignVars(card: Awaited<ReturnType<typeof findPreviewCard>>) {
  const branding = await settingsService.getBranding().catch(() => null);
  return {
    app_name: branding?.app_name || 'Duncit',
    content_card: cardMjml(card),
    content_title: card?.title || '',
    content_description: card?.description || '',
    content_url: card?.cta_url || '',
    content_image: card?.image_url || '',
  };
}

/**
 * The variables a campaign author can rely on, with what each one means.
 * `content_*` are deliberately not advertised: they only ever held dynamic
 * card content, and the card picker was removed — they now always render
 * empty, so offering them would be a lie. They are still SUBSTITUTED (see
 * campaignVars) so older campaigns re-render as they always did.
 */
const CAMPAIGN_VARIABLES: { name: keyof Awaited<ReturnType<typeof campaignVars>>; description: string }[] = [
  { name: 'app_name', description: 'Your app name, as set in Branding.' },
];

async function renderCampaign(input: {
  subject: string;
  mjml: string;
  card_type?: 'POD' | 'CLUB' | null;
  card_ref_id?: string | null;
  /** Set when this is the send itself, so the unsubscribe link says which campaign it was in. */
  campaign_id?: string;
}) {
  const card = await findPreviewCard(input.card_type, input.card_ref_id);
  // The fragment's own variables first — the logo, the support address, the
  // year, the unsubscribe link and the translated footer copy. `sendEmail`
  // supplies these on every templated send; a campaign does not go through it,
  // so without them the marketing footer renders its own `{{ }}` placeholders
  // as text. `emailPreviewVars` is that exact set, already assembled.
  const ref = input.campaign_id ? `${REF_CAMPAIGN}:${input.campaign_id}` : undefined;
  const vars = { ...(await emailPreviewVars({ ref })), ...(await campaignVars(card)) };
  // Wrapped in the MARKETING fragment — the one that carries the unsubscribe
  // line. Campaigns rendered bare, which is the one category where a missing
  // footer is a compliance problem rather than a cosmetic one.
  const rendered = await renderTemplateBody({ mjml: input.mjml, fragment_key: 'marketing', vars });
  return {
    subject: applyVars(input.subject, vars),
    html: rendered.html,
    errors: rendered.errors,
    detected_variables: detectVariables(input.mjml),
    card,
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

/** The email addresses a campaign sends to. A saved list resolves through its
 * criteria at send time, so the recipients are always current. */
export async function recipientsFor(audience: MarketingCampaignAudience, audienceListId?: any) {
  const emailable = { 'metadata.status': 'ACTIVE', 'auth.email': { $exists: true, $ne: '' } };
  let docs: any[];
  if (audience === 'AUDIENCE_LIST') {
    const { audienceListService } = await import('./audienceList.service');
    const ids = await audienceListService.memberIds(String(audienceListId ?? ''));
    docs = await UserModel.find({ ...emailable, _id: { $in: ids } })
      .select('auth.email')
      .lean()
      .exec();
  } else if (audience === 'ALL_USERS') {
    docs = await UserModel.find(emailable).select('auth.email').lean().exec();
  } else {
    docs = await NewsletterSubscriberModel.find({ unsubscribed_at: null })
      .select('email')
      .lean()
      .exec();
  }
  return [
    ...new Set(
      docs
        .map((doc: any) => String(doc?.auth?.email ?? doc?.email ?? '').toLowerCase().trim())
        .filter(Boolean)
    ),
  ];
}

function chunk<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Whether a campaign goes to CRM leads, who are written to one at a time. */
async function goesToLeads(doc: Pick<IMarketingCampaign, 'audience' | 'audience_list_id'>): Promise<boolean> {
  if (doc.audience !== 'AUDIENCE_LIST' || !doc.audience_list_id) return false;
  const { audienceListService } = await import('./audienceList.service');
  return (await audienceListService.kindOf(String(doc.audience_list_id))) === 'CRM';
}

async function leadsFor(doc: IMarketingCampaign) {
  const { audienceListService } = await import('./audienceList.service');
  return audienceListService.emailLeads(String(doc.audience_list_id));
}

function finishLeadSend(doc: IMarketingCampaign, counts: LeadSendCounts) {
  doc.delivery = { accepted: counts.sent, rejected: counts.failed, rejected_addresses: [] };
  doc.status = counts.sent > 0 ? 'SENT' : 'FAILED';
  doc.error = counts.sent > 0 ? null : 'No message could be delivered';
  doc.sent_at = new Date();
}

/**
 * Write to every lead of a CRM campaign. Runs on after the request that started
 * it — one message per lead takes as long as the list is — and again after a
 * restart, when the recipients already claimed are skipped.
 */
async function runLeadSend(doc: IMarketingCampaign, html: string): Promise<void> {
  try {
    const leads = await leadsFor(doc);
    doc.recipient_count = leads.length;
    // Filled here rather than handed over: a send resumed after a restart has only the stored HTML.
    const card = await findPreviewCard(doc.card?.type, doc.card?.ref_id);
    const subject = applyVars(doc.subject, { ...(await emailPreviewVars()), ...(await campaignVars(card)) });
    const counts = await sendToLeads({ campaign_id: doc.campaign_id, name: doc.name, subject, html }, leads);
    finishLeadSend(doc, counts);
  } catch (e) {
    doc.status = 'FAILED';
    doc.error = (e instanceof Error && e.message) || 'Campaign send failed';
  }
  await doc.save();
}

/** Start {@link runLeadSend} without holding the caller for it. */
function startLeadSend(doc: IMarketingCampaign, html: string): void {
  runLeadSend(doc, html).catch((error) =>
    logs.server.error('marketing', 'runLeadSend', { error, campaign_id: doc.campaign_id })
  );
}

async function sendCampaign(campaign_id: string) {
  const doc = await MarketingCampaignModel.findOne({ campaign_id }).exec();
  if (!doc) throw new GraphQLError('Campaign not found', { extensions: { code: 'NOT_FOUND' } });
  if (doc.status === 'SENT' || doc.status === 'SENDING') return toPub(doc);

  doc.status = 'SENDING';
  doc.error = null;
  await doc.save();

  try {
    const rendered = await renderCampaign({
      subject: doc.subject,
      mjml: doc.mjml,
      card_type: doc.card?.type ?? null,
      card_ref_id: doc.card?.ref_id ?? null,
      campaign_id: doc.campaign_id,
    });
    if (rendered.errors.length) throw new Error(rendered.errors.join('; '));
    const toLeads = await goesToLeads(doc);
    const recipients = toLeads
      ? (await leadsFor(doc)).map((lead) => lead.email)
      : await recipientsFor(doc.audience, doc.audience_list_id);
    if (!recipients.length) throw new Error('No recipients found for selected audience');
    const mailConfigs = await getMailConfigs();
    const campaignTo =
      (await getRuntimeEnvValue('CAMPAIGN_TO')) ||
      mailConfigs.from;
    // Instrument once, right before sending: the stored link table has to be
    // the one the delivered email actually points at.
    const { serverUrl } = await getUrlConfigs();
    const tracked = instrumentCampaignHtml(rendered.html, doc.campaign_id, serverUrl);
    doc.tracked_links = tracked.links.map((link) => ({ ...link, click_count: 0 }));
    doc.tracked_images = tracked.images.map((image) => ({ ...image, load_count: 0 }));
    if (toLeads) {
      doc.rendered_html = rendered.html;
      doc.recipient_count = recipients.length;
      await doc.save();
      await releaseFailedLeads(doc.campaign_id);
      startLeadSend(doc, tracked.html);
      return toPub(doc);
    }
    // What the SMTP server accepted and refused at handover. It is the only
    // delivery signal plain SMTP gives us — a later bounce never comes back
    // here, it goes to the envelope sender's mailbox.
    const delivery = { accepted: 0, rejected: 0, rejected_addresses: [] as string[] };
    const batches = chunk(recipients, 50);
    for (const [index, batch] of batches.entries()) {
      const info = await sendHtmlEmail({
        to: campaignTo,
        bcc: batch,
        subject: rendered.subject,
        html: tracked.html,
        category: 'marketing',
        // Named in the log. A campaign is the one send with no template slug,
        // so without this its rows say only "marketing" and nobody can tell
        // which campaign — or which batch of it — a refusal came from.
        source_detail: `${doc.name || doc.campaign_id} (batch ${index + 1}/${batches.length})`,
      });
      delivery.accepted += info.accepted?.length ?? 0;
      delivery.rejected += info.rejected?.length ?? 0;
      delivery.rejected_addresses.push(...(info.rejected ?? []).map(String));
    }
    doc.delivery = delivery;
    doc.status = 'SENT';
    // The CLEAN render is what gets stored: the View dialog renders this in an
    // iframe, and an instrumented copy would fire the open pixel — every admin
    // looking at a campaign would inflate its own open count.
    doc.rendered_html = rendered.html;
    doc.recipient_count = recipients.length;
    doc.sent_at = new Date();
    doc.error = null;
  } catch (e: any) {
    doc.status = 'FAILED';
    doc.error = e.message || 'Campaign send failed';
  }
  await doc.save();
  return toPub(doc);
}

function scheduleDoc(doc: IMarketingCampaign) {
  if (!doc.scheduled_at || doc.status !== 'SCHEDULED') return;
  const existing = timers.get(doc.campaign_id);
  if (existing) clearTimeout(existing);
  const delay = doc.scheduled_at.getTime() - Date.now();
  const timer = setTimeout(() => {
    timers.delete(doc.campaign_id);
    if (delay > MAX_TIMER_DELAY) scheduleDoc(doc);
    else
      sendCampaign(doc.campaign_id).catch((e) =>
        logs.server.error('marketing', 'scheduleDoc', {
          error: e,
          msg: 'Campaign send failed',
          campaign_id: doc.campaign_id,
        })
      );
  }, Math.max(0, Math.min(delay, MAX_TIMER_DELAY)));
  timers.set(doc.campaign_id, timer);
}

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
   * Delete a campaign.
   *
   * A SCHEDULED campaign owns a live setTimeout in this process. Dropping the
   * document without clearing it leaves a timer that fires at the scheduled
   * hour and tries to send a campaign that no longer exists — so cancelling
   * the timer is the delete, as much as removing the row is.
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
    const timer = timers.get(campaignId);
    if (timer) {
      clearTimeout(timer);
      timers.delete(campaignId);
    }
    await doc.deleteOne();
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
    const sendNow = payload.send_now || !scheduleAt || scheduleAt.getTime() <= Date.now();
    const doc = await MarketingCampaignModel.create({
      campaign_id: crypto.randomUUID(),
      name: payload.name,
      channel: payload.channel,
      audience: payload.audience,
      audience_list_id: payload.audience === 'AUDIENCE_LIST' ? payload.audience_list_id : null,
      subject: payload.subject,
      mjml: payload.mjml,
      rendered_html: rendered.html,
      card: rendered.card,
      scheduled_at: sendNow ? null : scheduleAt,
      status: sendNow ? 'DRAFT' : 'SCHEDULED',
      created_by: userId ?? null,
    });
    if (sendNow) return sendCampaign(doc.campaign_id);
    scheduleDoc(doc);
    return toPub(doc);
  },
  send: sendCampaign,
  async resumeSchedules() {
    const docs = await MarketingCampaignModel.find({ status: 'SCHEDULED' }).exec();
    docs.forEach(scheduleDoc);
    // A send to CRM leads that a restart cut short carries on where it stopped.
    const sending = await MarketingCampaignModel.find({ status: 'SENDING', audience: 'AUDIENCE_LIST' }).exec();
    const { serverUrl } = await getUrlConfigs();
    for (const doc of sending) {
      if (doc.rendered_html && (await goesToLeads(doc))) {
        startLeadSend(doc, instrumentCampaignHtml(doc.rendered_html, doc.campaign_id, serverUrl).html);
      }
    }
  },

  /** The list a campaign goes to, when it goes to one — who may send it depends on what the list holds. */
  async audienceListId(campaignId: string): Promise<string | null> {
    const doc = await MarketingCampaignModel.findOne({ campaign_id: campaignId }).select('audience_list_id').lean();
    return doc?.audience_list_id ? String(doc.audience_list_id) : null;
  },

  /** What happened to each lead a CRM campaign was sent to. Empty for every other campaign. */
  async recipientsTable(campaignId: string, full: boolean, input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<EmailCampaignRecipientDoc>(
      EmailCampaignRecipientModel,
      { campaign_id: campaignId },
      input,
      RECIPIENT_TABLE_CONFIG
    );
    return {
      rows: docs.map((row) => ({
        id: String(row._id),
        name: row.name ?? '',
        email: full ? row.email : maskEmail(row.email),
        lead_type: row.lead_type,
        lead_id: String(row.lead_id),
        status: row.status,
        reason: row.reason ?? '',
        opened_at: row.opened_at?.toISOString() ?? null,
        clicked_at: row.clicked_at?.toISOString() ?? null,
        created_at: row.created_at.toISOString(),
      })),
      total,
      page,
      page_size,
    };
  },
};