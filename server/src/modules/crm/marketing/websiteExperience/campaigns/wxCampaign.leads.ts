import { GraphQLError } from 'graphql';
import { contactService } from '@modules/crm/contact/contact.service';
import { crmService } from '@modules/crm/crm/crm.service';
import { leadPageUrl } from '@modules/crm/crm/leadLinks';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { findLeadDuplicates, type LeadDuplicateMatch } from '@modules/crm/leadDuplicate/leadDuplicate.service';
import { manualLogService } from '@modules/crm/manualLog/manualLog.service';
import { prospectLeadService } from '@modules/crm/prospectLead/prospectLead.service';
import { logs } from '@observability/log';
import { isEmailAddress } from '@utils/email';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { notFound, WxIssues } from '../shared/wx.errors';
import { count } from '../shared/wx.figures';
import { WX_FORM_FIELDS, type WxFormField, type WxLeadType } from '../shared/wx.fields';
import { liveSet } from '../shared/wx.live';
import { textOf } from '../shared/wx.registry';
import { openWindow } from '../shared/wx.schedule';
import { normalizePath, siteDef } from '../shared/wx.sites';
import type { CampaignContent, WxComponent, WxDevice, WxSite, WxValues } from '../shared/wx.types';
import { WxLeadModel, type LeadOutcome, type WxLeadDoc } from './wxCampaign.model';

/** A form somebody sent from a website: kept, then handed to the CRM with where it came from. */

export interface LeadInput {
  campaign_id: string;
  component_id: string;
  variant?: string | null;
  site: WxSite;
  path: string;
  device: WxDevice;
  name: string;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  address?: string | null;
  organisation?: string | null;
  instagram?: string | null;
  message?: string | null;
  consent: boolean;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
}

type Answers = Record<'name' | 'email' | 'phone' | 'city' | 'address' | 'organisation' | 'instagram' | 'message', string>;

const MAX: Readonly<Record<keyof Answers, number>> = { name: 120, email: 160, phone: 20, city: 80, address: 300, organisation: 120, instagram: 120, message: 2000 };
const ANSWER_OF: Readonly<Record<WxFormField, keyof Answers>> = {
  EMAIL: 'email',
  PHONE: 'phone',
  CITY: 'city',
  ADDRESS: 'address',
  ORGANISATION: 'organisation',
  INSTAGRAM: 'instagram',
  MESSAGE: 'message',
};
/** Nice to have: an empty answer is fine. */
const OPTIONAL: ReadonlySet<WxFormField> = new Set(['ORGANISATION', 'INSTAGRAM', 'MESSAGE']);

const PHONE = /^\+?\d{8,15}$/;

const trimmed = (value: string | null | undefined, max: number): string => (value ?? '').trim().slice(0, max);

function answersOf(input: LeadInput): Answers {
  return {
    name: trimmed(input.name, MAX.name),
    email: trimmed(input.email, MAX.email).toLowerCase(),
    phone: trimmed(input.phone, 40).replaceAll(/[\s()-]/g, '').slice(0, MAX.phone),
    city: trimmed(input.city, MAX.city),
    address: trimmed(input.address, MAX.address),
    organisation: trimmed(input.organisation, MAX.organisation),
    instagram: trimmed(input.instagram, MAX.instagram),
    message: trimmed(input.message, MAX.message),
  };
}

const askedBy = (values: WxValues): WxFormField[] => (Array.isArray(values.form_fields) ? WX_FORM_FIELDS.filter((field) => (values.form_fields as string[]).includes(field)) : []);

/** What the form asked is there and well formed; what it did not ask is dropped. */
export function checkAnswers(answers: Answers, asked: readonly WxFormField[], consent: boolean): void {
  const issues = new WxIssues();
  if (answers.name.length < 2) issues.add('name', 'Tell us your name.');
  if (!consent) issues.add('consent', 'Please agree to be contacted.');
  for (const field of asked) {
    const key = ANSWER_OF[field];
    if (!answers[key] && !OPTIONAL.has(field)) issues.add(key, 'This is needed.');
  }
  if (answers.email && !isEmailAddress(answers.email)) issues.add('email', 'This is not an email address.');
  if (answers.phone && !PHONE.test(answers.phone)) issues.add('phone', 'This is not a phone number.');
  issues.refuseWrong();
}

function onlyAsked(answers: Answers, asked: readonly WxFormField[]): Answers {
  const kept = { ...answers };
  for (const field of WX_FORM_FIELDS) if (!asked.includes(field)) kept[ANSWER_OF[field]] = '';
  return kept;
}

interface LiveForm {
  id: string;
  content: CampaignContent;
  component: WxComponent;
}

/** The live campaign's form, on that website, right now. A draft's form takes nothing. */
async function liveForm(input: LeadInput): Promise<LiveForm> {
  const { campaigns } = await liveSet();
  const record = campaigns.find((one) => String(one._id) === input.campaign_id);
  const running = record && openWindow(record.live_windows, new Date()) ? record.live : null;
  const component = running?.components.find((one) => one.id === input.component_id && one.enabled);
  if (!running?.sites.includes(input.site) || !component || askedBy(component.values).length === 0) throw notFound('open form');
  return { id: input.campaign_id, content: running, component };
}

const LEAD_SOURCE = 'Website';

function noteFor(form: LiveForm, input: LeadInput, answers: Answers): string {
  const variant = input.variant ? `, variant ${input.variant}` : '';
  return [
    `Website campaign "${form.content.name}" on ${siteDef(input.site).name} (${normalizePath(input.path)}).`,
    `Campaign ${form.id}, form ${form.component.id}${variant}.`,
    answers.organisation ? `Organisation: ${answers.organisation}` : '',
    answers.message ? `Message: ${answers.message}` : '',
    'Agreed to be contacted.',
  ]
    .filter(Boolean)
    .join('\n');
}

function crmInput(leadType: Exclude<WxLeadType, 'GENERAL'>, answers: Answers, note: string): Record<string, unknown> {
  const instagram = answers.instagram.replace(/^@/, '');
  const instagram_link = instagram && !instagram.includes('/') ? `https://www.instagram.com/${instagram}/` : instagram;
  const shared = {
    city: answers.city,
    contacts: [{ name: answers.name, role: '', mobile_number: answers.phone, whatsapp_number: '', email: answers.email }],
    instagram_link,
    lead_source: LEAD_SOURCE,
    tags: ['Website campaign'],
  };
  const business = answers.organisation || answers.name;
  switch (leadType) {
    case 'VENUE_LEAD':
      return { ...shared, venue_name: business, full_address: answers.address, remarks: note };
    case 'HOST_LEAD':
      return { ...shared, host_name: answers.name, organization_name: answers.organisation, notes: note };
    case 'CREATOR_LEAD':
      return { ...shared, creator_name: answers.name, handle: instagram ? `@${instagram}` : '', notes: note };
    case 'COMMUNITY_LEAD':
      return { ...shared, community_name: business, notes: note };
    default:
      return { ...shared, seller_name: answers.name, brand_name: business, notes: note };
  }
}

async function createLead(leadType: Exclude<WxLeadType, 'GENERAL'>, input: Record<string, unknown>): Promise<string> {
  switch (leadType) {
    case 'VENUE_LEAD':
      return String((await crmService.createVenueLead(input))?.id);
    case 'HOST_LEAD':
      return String((await crmService.createHostLead(input))?.id);
    case 'ECOMM_LEAD':
      return String((await crmService.createEcommLead(input))?.id);
    default:
      return String((await prospectLeadService.create(leadType, input))?.id);
  }
}

interface Delivery {
  outcome: LeadOutcome;
  crm_lead_type: string;
  crm_lead_id: string;
  failure: string;
}

const NOWHERE: Delivery = { outcome: 'FAILED', crm_lead_type: '', crm_lead_id: '', failure: '' };

/** The CRM already has them: the enquiry goes on their lead, so one person is never worked twice. */
async function addToLead(match: LeadDuplicateMatch, note: string): Promise<Delivery> {
  await manualLogService.create(
    { entity_type: match.entity_type, entity_id: match.lead_id, summary: 'Website campaign enquiry', body_html: `<p>${note.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('\n', '<br>')}</p>`, body_text: note },
    { id: '', roles: [] }
  );
  return { outcome: 'DUPLICATE', crm_lead_type: match.entity_type, crm_lead_id: match.lead_id, failure: '' };
}

async function toCrm(leadType: Exclude<WxLeadType, 'GENERAL'>, answers: Answers, note: string): Promise<Delivery> {
  const contacts = [{ mobile_number: answers.phone, email: answers.email }];
  const [match] = await findLeadDuplicates({ contacts, website: '' });
  if (match) return addToLead(match, note);
  const id = await createLead(leadType, crmInput(leadType, answers, note));
  return { outcome: 'CREATED', crm_lead_type: leadType, crm_lead_id: id, failure: '' };
}

async function toSupport(answers: Answers, form: LiveForm, note: string): Promise<Delivery> {
  await contactService.submit({ name: answers.name, email: answers.email, subject: `Website campaign: ${form.content.name}`.slice(0, 200), message: note });
  return { ...NOWHERE, outcome: 'CONTACT' };
}

/** The enquiry is kept whatever happens next: a refusal is written beside it for the team to act on. */
async function deliver(leadType: WxLeadType, answers: Answers, form: LiveForm, note: string): Promise<Delivery> {
  try {
    return leadType === 'GENERAL' ? await toSupport(answers, form, note) : await toCrm(leadType, answers, note);
  } catch (error) {
    logs.server.error('websiteCampaigns', 'deliverLead', { error, campaign_id: form.id, lead_type: leadType });
    return { ...NOWHERE, failure: error instanceof GraphQLError ? error.message.slice(0, 300) : 'The CRM did not answer.' };
  }
}

export async function submitLead(input: LeadInput): Promise<{ ok: boolean; message: string }> {
  const form = await liveForm(input);
  const { values } = form.component;
  const asked = askedBy(values);
  const answers = onlyAsked(answersOf(input), asked);
  checkAnswers(answers, asked, input.consent);
  const leadType = values.lead_type as WxLeadType;
  const variant = form.content.variants.some((one) => one.key === input.variant) ? String(input.variant) : '';
  const delivery = await deliver(leadType, answers, form, noteFor(form, input, answers));
  await WxLeadModel.create({
    ...answers,
    ...delivery,
    campaign_id: form.id,
    campaign_name: form.content.name,
    component_id: form.component.id,
    variant,
    site: input.site,
    path: normalizePath(input.path).slice(0, 200),
    device: input.device,
    lead_type: leadType,
    utm_source: trimmed(input.utm_source, 100),
    utm_medium: trimmed(input.utm_medium, 100),
    utm_campaign: trimmed(input.utm_campaign, 100),
  });
  // A sent form is counted by the server itself: a lead is never a guess of the page's.
  const counters = form.content.goal === 'LEAD' ? { submissions: 1, conversions: 1 } : { submissions: 1 };
  await count({ kind: 'CAMPAIGN', entity_id: form.id, component_id: form.component.id, variant, site: input.site, path: input.path, device: input.device }, counters);
  return { ok: true, message: textOf(values.form_success_heading) };
}

export const LEAD_TABLE: TableEntityConfig = {
  searchFields: ['name', 'campaign_name', 'city'],
  sortFields: { created_at: 'created_at', campaign_name: 'campaign_name', site: 'site', outcome: 'outcome', lead_type: 'lead_type' },
  filterFields: {
    campaign_id: { type: 'string' },
    component_id: { type: 'string' },
    site: { type: 'enum' },
    lead_type: { type: 'enum' },
    outcome: { type: 'enum' },
    device: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

const hidden = (value: string, keep: number): string => (value ? `${'•'.repeat(Math.max(value.length - keep, 3))}${value.slice(-keep)}` : '');

function maskedEmail(email: string): string {
  const [user, host] = email.split('@');
  return host ? `${user.slice(0, 1)}•••@${host}` : '';
}

/** A submission as it is shown: contacts in full only to a seat that reads the CRM. */
export function leadView(row: WxLeadDoc, full: boolean) {
  const crmType = row.crm_lead_type as CrmLeadEntityType | '';
  return {
    ...row,
    id: String(row._id),
    variant: row.variant || null,
    email: full ? row.email : maskedEmail(row.email),
    phone: full ? row.phone : hidden(row.phone, 2),
    message: full ? row.message : '',
    crm_lead_id: row.crm_lead_id || null,
    crm_url: crmType && row.crm_lead_id ? leadPageUrl(crmType, row.crm_lead_id) : null,
    created_at: new Date(row.created_at).toISOString(),
  };
}

export async function leadTable(query: TableQueryInput | null | undefined, full: boolean) {
  const { docs, ...page } = await runTableQuery<{ toObject(): WxLeadDoc }>(WxLeadModel, {}, query, LEAD_TABLE);
  return { rows: docs.map((doc) => leadView(doc.toObject(), full)), ...page };
}
