import crypto from 'node:crypto';
import { z } from 'zod';
import { sendHtmlEmail } from '@services/email/email.service';
import { inSequence } from '@utils/in-sequence';
import { EmailCampaignRecipientModel } from '../../emailCampaignRecipient.model';
import { MarketingCampaignModel, type IMarketingCampaign, type MarketingCampaignAudience } from '../../marketing.model';
import { assertListSendable, cleanAudience, audienceSnapshot, handPickedOf, keptByHand, type AudienceInput, type CleanAudience } from '../campaignAudience';
import { campaignSettings } from '../campaignSettings.service';
import { INTERRUPTED, refreshCounts } from '../campaignEngine';
import { utmFor } from '../campaignUtm';
import { CAMPAIGN_LIMITS as LIMITS } from '../campaign.limits';
import { bad, flag, line, notFound } from '../campaign.input';
import { CAMPAIGN_ENGINE, type CampaignAudienceKind } from '../campaign.types';
import { EMAIL_BODY_MODES, PERSON_VARIABLES, bodyMjml, mergePerson, unknownVariables, variablesIn, type EmailBodyMode, type PersonValues } from './email.content';
import { audienceOf, emailEngine, planEmail } from './email.engine';
import { CAMPAIGN_VARIABLES, renderCampaign } from './email.render';

/** Writing, launching and trying out an email campaign. Sending it is email.engine.ts. */

export interface EmailCampaignInput {
  id?: string | null;
  name: string;
  description?: string | null;
  audience?: AudienceInput | null;
  subject?: string | null;
  preheader?: string | null;
  reply_to?: string | null;
  body_mode?: EmailBodyMode | null;
  body?: string | null;
  ignore_quiet?: boolean | null;
}

const draftSchema = z.object({
  name: z.string().trim().min(LIMITS.nameMin).max(LIMITS.nameMax),
  description: line(LIMITS.descriptionMax),
  subject: line(LIMITS.subjectMax),
  preheader: line(LIMITS.preheaderMax),
  reply_to: z
    .union([z.literal(''), z.email()])
    .nullish()
    .transform((value) => value ?? ''),
  body_mode: z.enum(EMAIL_BODY_MODES).nullish().transform((value) => value ?? 'MJML'),
  body: z.string().max(LIMITS.emailBodyMax).nullish().transform((value) => value ?? ''),
  ignore_quiet: flag(false),
});

const AUDIENCES: readonly CampaignAudienceKind[] = ['LIST', 'ALL_USERS', 'SUBSCRIBERS'];

const STORED_AUDIENCE: Readonly<Partial<Record<CampaignAudienceKind, MarketingCampaignAudience>>> = {
  LIST: 'AUDIENCE_LIST',
  ALL_USERS: 'ALL_USERS',
  SUBSCRIBERS: 'NEWSLETTER_SUBSCRIBERS',
};

/** The stored audience as the campaign screens name it. */
export const audienceInputOf = (doc: Pick<IMarketingCampaign, 'audience' | 'audience_list_id' | 'exclude_list_ids' | 'removed_people' | 'forced_people'>): CleanAudience => ({
  kind: audienceOf(doc).kind,
  list_id: doc.audience_list_id ? String(doc.audience_list_id) : null,
  exclude_list_ids: doc.exclude_list_ids.map(String),
  ...keptByHand(doc),
});

function parseDraft(input: EmailCampaignInput) {
  const parsed = draftSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  const { path, message } = parsed.error.issues[0];
  throw bad(`${path.join('.')}: ${message}`, String(path[0]));
}

/** The document behind a saved campaign. */
function toFields(input: EmailCampaignInput) {
  const draft = parseDraft(input);
  const audience = cleanAudience(input.audience, AUDIENCES);
  return {
    ...draft,
    mjml: draft.body.trim() ? bodyMjml({ mode: draft.body_mode, body: draft.body, preheader: draft.preheader }) : '',
    channel: 'EMAIL' as const,
    audience: STORED_AUDIENCE[audience.kind],
    audience_list_id: audience.list_id,
    exclude_list_ids: audience.exclude_list_ids,
    ...handPickedOf(audience),
  };
}

async function find(campaignId: string): Promise<IMarketingCampaign> {
  const doc = await MarketingCampaignModel.findOne({ campaign_id: campaignId }).exec();
  if (!doc) throw notFound();
  return doc;
}

const EDITABLE = new Set(['DRAFT', 'SCHEDULED']);

/** Save what was written. A campaign can be changed until it starts going out. */
export async function saveEmailCampaign(input: EmailCampaignInput, userId: string | null): Promise<IMarketingCampaign> {
  const fields = toFields(input);
  if (!input.id) return MarketingCampaignModel.create({ ...fields, campaign_id: crypto.randomUUID(), status: 'DRAFT', created_by: userId });
  const saved = await MarketingCampaignModel.findOneAndUpdate({ campaign_id: input.id, status: { $in: [...EDITABLE] } }, { $set: { ...fields, status: 'DRAFT', scheduled_at: null } }, { new: true });
  if (saved) return saved;
  await find(input.id);
  throw bad('That campaign has started and cannot be changed');
}

/** What is still missing before a campaign can go out. */
async function assertReady(doc: IMarketingCampaign): Promise<void> {
  if (doc.subject.trim().length < LIMITS.subjectMin) throw bad(`Write a subject of at least ${LIMITS.subjectMin} characters`, 'subject');
  if (doc.mjml.trim().length < 20) throw bad('Write the email before sending it', 'body');
  const rendered = await renderCampaign({ subject: doc.subject, mjml: doc.mjml, card_type: doc.card?.type ?? null, card_ref_id: doc.card?.ref_id ?? null });
  if (rendered.errors.length > 0) throw bad(rendered.errors.join('; '), 'body');
}

const launchFields = async (doc: IMarketingCampaign) => ({
  engine: CAMPAIGN_ENGINE,
  error: null,
  prepared_at: null,
  hold_until: null,
  hold_reason: '',
  audience_snapshot: await audienceSnapshot(audienceInputOf(doc)),
  utm: (await campaignSettings()).utm_enabled ? utmFor('EMAIL', doc.name, doc.campaign_id) : null,
});

/** Hand a campaign to the engine, now or for a time. Nothing is sent here. */
export async function launchEmail(doc: IMarketingCampaign, at: Date | null): Promise<IMarketingCampaign> {
  await assertReady(doc);
  const now = new Date();
  const later = at !== null && at > now;
  const launched = await MarketingCampaignModel.findOneAndUpdate(
    { _id: doc._id, status: { $in: [...EDITABLE] } },
    {
      $set: {
        ...(await launchFields(doc)),
        status: later ? 'SCHEDULED' : 'SENDING',
        scheduled_at: later ? at : null,
        started_at: later ? null : now,
      },
    },
    { new: true }
  );
  if (!launched) throw bad('That campaign has already started');
  return launched;
}

/** Launch from the campaign screens: refused when it would reach nobody, so it is said before and not after. */
export async function launchEmailCampaign(campaignId: string, at: Date | null): Promise<IMarketingCampaign> {
  const doc = await find(campaignId);
  const plan = await planEmail(doc);
  if (plan.send.length === 0) throw bad('Nobody in this audience can be reached by email', 'audience');
  return launchEmail(doc, at);
}

/**
 * Try the messages that failed again, and whoever was never got round to. Nobody
 * who got one, asked not to, or may have got one is written to.
 */
export async function retryEmail(doc: IMarketingCampaign): Promise<IMarketingCampaign> {
  await assertListSendable(doc.audience_list_id);
  const { modifiedCount } = await EmailCampaignRecipientModel.updateMany(
    { campaign_id: doc.campaign_id, status: 'FAILED', reason: { $ne: INTERRUPTED } },
    { $set: { status: 'PENDING', reason: '', claimed_at: null } }
  );
  const { PENDING } = await refreshCounts(emailEngine, doc.campaign_id);
  if (modifiedCount + PENDING === 0) throw bad('There is nobody left to try again');
  // One that failed while it was being prepared is prepared again: it has nothing to send yet.
  const restarted = await MarketingCampaignModel.findOneAndUpdate(
    { _id: doc._id },
    { $set: { status: 'SENDING', engine: CAMPAIGN_ENGINE, error: null, started_at: new Date() } },
    { new: true }
  );
  return restarted ?? doc;
}

export const emailCampaignById = find;

const SAMPLE: PersonValues = { first_name: 'Asha', last_name: 'Rao', full_name: 'Asha Rao', city: 'Pune', state: 'Maharashtra' };

/** A campaign as somebody would read it, with what it uses and what nothing fills. */
export async function previewEmail(input: Pick<EmailCampaignInput, 'subject' | 'preheader' | 'body_mode' | 'body'>) {
  const subject = input.subject ?? '';
  const body = input.body ?? '';
  const mjml = bodyMjml({ mode: input.body_mode ?? 'MJML', body, preheader: input.preheader ?? '' });
  const rendered = await renderCampaign({ subject, mjml });
  const known = CAMPAIGN_VARIABLES.map((variable) => variable.name as string);
  return {
    subject: mergePerson(rendered.subject, SAMPLE, 'TEXT'),
    html: mergePerson(rendered.html, SAMPLE, 'HTML'),
    errors: rendered.errors,
    variables: [...new Set([...variablesIn(subject), ...variablesIn(body)])],
    unknown_variables: unknownVariables(`${subject} ${body}`, known),
    size_kb: Math.round((Buffer.byteLength(rendered.html) / 1024) * 10) / 10,
  };
}

/** Everything the subject and the body may say, with how it would read. */
export const emailVariables = () => [
  ...PERSON_VARIABLES.map((name) => ({ name, sample: SAMPLE[name] })),
  ...CAMPAIGN_VARIABLES.map((variable) => ({ name: variable.name, sample: '' })),
];

const testSchema = z.array(z.email()).min(1).max(LIMITS.testAddresses);

/** Send what was written to whoever asked to see it first. It is not the campaign: nothing is tracked or counted. */
export async function sendEmailTest(input: Pick<EmailCampaignInput, 'subject' | 'preheader' | 'body_mode' | 'body' | 'reply_to'>, to: readonly string[] | null | undefined): Promise<number> {
  const settings = await campaignSettings();
  const parsed = testSchema.safeParse(to?.length ? to : settings.email_test_to);
  if (!parsed.success) throw bad('Type the address to send the test to', 'to');
  const preview = await previewEmail(input);
  if (preview.errors.length > 0) throw bad(preview.errors.join('; '), 'body');
  if (!preview.subject.trim()) throw bad('Write a subject before sending a test', 'subject');
  const results = await inSequence(parsed.data, (address) =>
    sendHtmlEmail({
      to: address,
      subject: `[Test] ${preview.subject}`,
      html: preview.html,
      // A test goes to whoever asked for it, whatever marketing email they get.
      category: 'internal',
      replyTo: input.reply_to || settings.email_reply_to || undefined,
      source: 'TEST',
      source_detail: 'Campaign test',
    })
  );
  const sent = results.filter((result) => !result.skipped).length;
  if (sent === 0) throw bad('The test could not be delivered. Check the mailbox in the Tech portal.');
  return sent;
}
