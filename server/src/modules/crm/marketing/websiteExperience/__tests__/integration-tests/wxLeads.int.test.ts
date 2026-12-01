import { GraphQLError } from 'graphql';
import { contactService } from '@modules/crm/contact/contact.service';
import { ContactSubmissionModel } from '@modules/crm/contact/contact.model';
import { EcommLeadModel, HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { crmService } from '@modules/crm/crm/crm.service';
import { CommunityLeadModel, CreatorLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { WxLeadModel } from '../../campaigns/wxCampaign.model';
import { leadTable, submitLead, type LeadInput } from '../../campaigns/wxCampaign.leads';
import { websiteCampaignResolvers } from '../../campaigns/wxCampaign.resolver';
import { websiteCampaignService } from '../../campaigns/wxCampaign.service';
import { WxStatModel } from '../../shared/wx.models';
import type { WxLeadType } from '../../shared/wx.fields';
import { actor, as, draftCampaign, forgetAll, gone, indexesReady, leadForm, liveCampaign, nobody, pathsOf, refusal } from '../fixtures';

jest.mock('@services/email/email.service', () => ({ ...jest.requireActual('@services/email/email.service'), sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/support/ticket/ticket.fromContact', () => ({ ticketFromContact: jest.fn().mockResolvedValue('ticket-1') }));

/** A form somebody sent, all the way to the CRM. */

beforeAll(indexesReady, 60_000);
beforeEach(forgetAll);
afterEach(() => jest.restoreAllMocks());

const idOf = (record: { _id: unknown }) => String(record._id);
const ALL_FIELDS = ['EMAIL', 'PHONE', 'CITY', 'ADDRESS', 'ORGANISATION', 'INSTAGRAM', 'MESSAGE'];

const formOf = async (lead_type: WxLeadType, form_fields = ALL_FIELDS, over: object = {}) =>
  idOf(await liveCampaign({ name: 'Host drive', goal: 'LEAD', components: [leadForm({ values: { heading: 'Form', lead_type, form_fields, form_success_heading: 'Thank you' } })], ...over }));

const sent = (campaign_id: string, over: Partial<LeadInput> = {}): LeadInput => ({
  campaign_id,
  component_id: 'form-0001',
  site: 'MAIN',
  path: '/?utm_source=x',
  device: 'MOBILE',
  name: ' Asha Rao ',
  email: 'Asha@Example.com',
  phone: '+91 98111-22233',
  city: 'Lucknow',
  address: '12 Hazratganj',
  organisation: 'Clay People',
  instagram: '@claypeople',
  message: 'Tuesdays suit us.',
  consent: true,
  utm_source: 'instagram',
  utm_medium: 'social',
  utm_campaign: 'winter',
  ...over,
});

describe('a lead', () => {
  it.each([
    ['HOST_LEAD', HostLeadModel, { host_name: 'Asha Rao', organization_name: 'Clay People', city: 'Lucknow' }],
    ['VENUE_LEAD', VenueLeadModel, { venue_name: 'Clay People', full_address: '12 Hazratganj', city: 'Lucknow' }],
    ['CREATOR_LEAD', CreatorLeadModel, { creator_name: 'Asha Rao', handle: '@claypeople' }],
    ['COMMUNITY_LEAD', CommunityLeadModel, { community_name: 'Clay People' }],
    ['ECOMM_LEAD', EcommLeadModel, { seller_name: 'Asha Rao', brand_name: 'Clay People' }],
  ] as const)('%s is made in the CRM with where it came from', async (type, model, expected) => {
    const id = await formOf(type);
    expect(await submitLead(sent(id))).toEqual({ ok: true, message: 'Thank you' });
    const lead = await (model as typeof HostLeadModel).findOne({}).lean();
    expect(lead).toMatchObject({ ...expected, lead_source: 'Website', tags: ['Website campaign'], instagram_link: 'https://www.instagram.com/claypeople/' });
    expect(lead?.contacts?.[0]).toMatchObject({ name: 'Asha Rao', mobile_number: '+919811122233', email: 'asha@example.com' });
    const note = String((lead as { notes?: string }).notes ?? (lead as { remarks?: string }).remarks);
    for (const part of ['Website campaign "Host drive"', 'Duncit Main Website', `Campaign ${id}`, 'Tuesdays suit us.', 'Agreed to be contacted']) expect(note).toContain(part);
    expect(await WxLeadModel.findOne({}).lean()).toMatchObject({ campaign_id: id, campaign_name: 'Host drive', site: 'MAIN', path: '/', device: 'MOBILE', lead_type: type, outcome: 'CREATED', crm_lead_type: type, crm_lead_id: String(lead?._id), utm_source: 'instagram', utm_campaign: 'winter' });
  });

  it('takes a name where there is no organisation, and an Instagram address as it is', async () => {
    const id = await formOf('VENUE_LEAD');
    await submitLead(sent(id, { organisation: '', message: '', instagram: 'https://www.instagram.com/clay/' }));
    expect(await VenueLeadModel.findOne({}).lean()).toMatchObject({ venue_name: 'Asha Rao', instagram_link: 'https://www.instagram.com/clay/' });
    const creator = await formOf('CREATOR_LEAD', ['EMAIL']);
    await submitLead(sent(creator, { email: 'new@example.com', instagram: '@dropped' }));
    expect(await CreatorLeadModel.findOne({}).lean()).toMatchObject({ handle: '', instagram_link: '' });
  });

  it('somebody the CRM already has is added to, never written twice', async () => {
    const existing = await crmService.createHostLead({ host_name: 'Clay People', contacts: [{ name: 'A', mobile_number: '+91 98111 22233', email: '' }] });
    const id = await formOf('VENUE_LEAD');
    await submitLead(sent(id, { message: 'Call <me> & co' }));
    expect(await VenueLeadModel.countDocuments({})).toBe(0);
    const lead = await HostLeadModel.findById(existing?.id).lean();
    const entry = lead?.activity_log?.find((one: { type?: string }) => one.type === 'NOTE') as { summary?: string; body_text?: string };
    expect(entry).toMatchObject({ summary: 'Website campaign enquiry' });
    expect(entry.body_text).toContain('Host drive');
    expect(await WxLeadModel.findOne({}).lean()).toMatchObject({ outcome: 'DUPLICATE', crm_lead_type: 'HOST_LEAD', crm_lead_id: existing?.id, lead_type: 'VENUE_LEAD' });
  });

  it('a contact enquiry goes to Support', async () => {
    const id = await formOf('GENERAL', ['EMAIL', 'MESSAGE']);
    await submitLead(sent(id));
    expect(await ContactSubmissionModel.findOne({}).lean()).toMatchObject({ name: 'Asha Rao', email: 'asha@example.com', subject: 'Website campaign: Host drive' });
    expect(await WxLeadModel.findOne({}).lean()).toMatchObject({ outcome: 'CONTACT', crm_lead_id: '', phone: '', city: '' });
  });

  it('is kept when the CRM refuses it, with why', async () => {
    const id = await formOf('HOST_LEAD');
    jest.spyOn(crmService, 'createHostLead').mockRejectedValueOnce(new Error('socket hang up'));
    expect((await submitLead(sent(id))).ok).toBe(true);
    expect(await WxLeadModel.findOne({}).lean()).toMatchObject({ outcome: 'FAILED', failure: 'The CRM did not answer.', name: 'Asha Rao' });
    const general = await formOf('GENERAL', ['EMAIL']);
    jest.spyOn(contactService, 'submit').mockRejectedValueOnce(new GraphQLError('Name is required'));
    await submitLead(sent(general));
    expect((await WxLeadModel.findOne({ campaign_id: general }).lean())?.failure).toBe('Name is required');
  });

  it('is counted by the server: the form once, and as a conversion when it is the goal', async () => {
    const id = await formOf('HOST_LEAD');
    await submitLead(sent(id));
    expect(await WxStatModel.findOne({ entity_id: id }).lean()).toMatchObject({ component_id: 'form-0001', page: '/', device: 'MOBILE', submissions: 1, conversions: 1 });
    const clicks = await formOf('HOST_LEAD', ['EMAIL'], { goal: 'CTA_CLICK', components: [leadForm({ values: { heading: 'Form', form_fields: ['EMAIL'] } }), { type: 'FLOATING_CTA', values: { cta_label: 'Go', cta_url: '/' } }] });
    await submitLead(sent(clicks, { email: 'other@example.com' }));
    const row = await WxStatModel.findOne({ entity_id: clicks }).lean();
    expect(row).toMatchObject({ submissions: 1 });
    expect(row?.conversions ?? 0).toBe(0);
  });

  it('remembers a variant the campaign has', async () => {
    const variants = [{ key: 'A', name: 'A', weight: 50 }, { key: 'B', name: 'B', weight: 50 }];
    const id = await formOf('HOST_LEAD', ['EMAIL'], { variants });
    await submitLead(sent(id, { variant: 'B' }));
    await submitLead(sent(id, { variant: 'Z', email: 'other@example.com' }));
    expect((await WxLeadModel.find({}).sort({ created_at: 1 }).lean()).map((row) => row.variant)).toEqual(['B', '']);
    const host = await HostLeadModel.findOne({}).lean();
    expect(host?.notes).toContain('variant B');
  });
});

describe('a form that is not filled in', () => {
  it.each([
    [{ name: 'A' }, ['name']],
    [{ consent: false }, ['consent']],
    [{ email: '' }, ['email']],
    [{ email: 'not an address' }, ['email']],
    [{ phone: '12' }, ['phone']],
    [{ city: null, address: undefined }, ['city', 'address']],
  ])('%j is refused, and nothing is kept', async (over, paths) => {
    const id = await formOf('VENUE_LEAD');
    expect(pathsOf(await refusal(() => submitLead(sent(id, over))))).toEqual(paths);
    expect(await WxLeadModel.countDocuments({})).toBe(0);
    expect(await VenueLeadModel.countDocuments({})).toBe(0);
  });

  it('an organisation, an account and a message may stay empty', async () => {
    const id = await formOf('HOST_LEAD');
    expect((await submitLead(sent(id, { organisation: null, instagram: null, message: null, utm_source: null }))).ok).toBe(true);
  });
});

describe('a form that is not open', () => {
  it('takes nothing: a draft, a paused campaign, another website, a component that is off or has no form', async () => {
    const draft = idOf(await draftCampaign({ goal: 'LEAD', components: [leadForm()] }));
    const live = await liveCampaign({ name: 'Open one', goal: 'LEAD', components: [leadForm()] });
    const bar = idOf(await liveCampaign({ name: 'A bar', components: [{ type: 'ANNOUNCEMENT_BAR', id: 'form-0001', values: { heading: 'A', cta_label: 'Go', cta_url: '/' } }] }));
    const off = idOf(await liveCampaign({ name: 'Off one', goal: 'LEAD', components: [leadForm(), leadForm({ id: 'form-0002', enabled: false })] }));
    const refusedWith = async (input: LeadInput) => (await refusal(() => submitLead(input)))?.code;
    expect(await refusedWith(sent(draft))).toBe('NOT_FOUND');
    expect(await refusedWith(sent(gone()))).toBe('NOT_FOUND');
    expect(await refusedWith(sent(bar))).toBe('NOT_FOUND');
    expect(await refusedWith(sent(off, { component_id: 'form-0002' }))).toBe('NOT_FOUND');
    expect(await refusedWith(sent(idOf(live), { site: 'ADS' }))).toBe('NOT_FOUND');
    expect(await refusedWith(sent(idOf(live), { component_id: 'other' }))).toBe('NOT_FOUND');
    await websiteCampaignService.pause(idOf(live), 1, actor);
    expect(await refusedWith(sent(idOf(live)))).toBe('NOT_FOUND');
  });

  it('asks who is not signed in to prove they are a person', async () => {
    const id = await formOf('HOST_LEAD');
    const { submitWebsiteCampaignLead: send } = websiteCampaignResolvers.Mutation;
    expect(await refusal(() => send(null, { input: sent(id) }, nobody))).toMatchObject({ code: 'CAPTCHA_REQUIRED' });
    expect(await send(null, { input: sent(id) }, as('USER'))).toEqual({ ok: true, message: 'Thank you' });
  });
});

describe('the list of leads', () => {
  it('hides contacts from a seat that does not read the CRM', async () => {
    const id = await formOf('HOST_LEAD');
    await submitLead(sent(id));
    const [masked] = (await leadTable({ filters: [{ field: 'campaign_id', op: 'eq', value: id }] }, false)).rows;
    expect(masked).toMatchObject({ name: 'Asha Rao', email: 'a•••@example.com', message: '', variant: null });
    expect(masked.phone).toMatch(/^•+33$/);
    const [full] = (await leadTable(null, true)).rows;
    expect(full).toMatchObject({ email: 'asha@example.com', phone: '+919811122233', message: 'Tuesdays suit us.' });
    expect(full.crm_url).toContain('/host-leads/');
    expect((await leadTable({ filters: [{ field: 'outcome', op: 'eq', value: 'FAILED' }] }, true)).rows).toEqual([]);
  });

  it('has nothing to hide where nothing was given', async () => {
    await WxLeadModel.create({ campaign_id: gone(), component_id: 'form-0001', site: 'MAIN', device: 'MOBILE', lead_type: 'GENERAL', outcome: 'CONTACT', variant: 'B' });
    const [row] = (await leadTable(null, false)).rows;
    expect(row).toMatchObject({ email: '', phone: '', crm_lead_id: null, crm_url: null, variant: 'B' });
  });
});
