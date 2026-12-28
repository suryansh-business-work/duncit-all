jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.gateway'),
  isAisensyConfigured: jest.fn(async () => true),
}));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.project'),
  isProjectApiConfigured: jest.fn(async () => true),
  listCampaigns: jest.fn(),
  listTemplates: jest.fn(),
}));
jest.mock('@modules/platform/aisensy/aisensy.insights', () => ({
  ...jest.requireActual('@modules/platform/aisensy/aisensy.insights'),
  aisensyWallet: jest.fn(),
  campaignUsage: jest.fn(async () => []),
  campaignOutcome: jest.fn(async () => []),
  campaignBill: jest.fn(async () => ({ messages: 0, credit: 0, countries: [], conversations: [] })),
}));

import mongoose, { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { aisensyWallet } from '@modules/platform/aisensy/aisensy.insights';
import { listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { aisensyService } from '@modules/platform/aisensy/aisensy.service';
import { appPopupService } from '@modules/engagement/appPopup/appPopup.service';
import { MailPreferenceModel } from '@modules/content/mailPreference/mailPreference.model';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { EmailVerificationModel } from '@modules/crm/emailVerification/emailVerification.model';
import { audienceListService } from '../../../audienceList.service';
import { contact, define, venue, waLead } from '../../../crmAudience/__tests__/fixtures';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { WaCampaignModel } from '../../../waCampaign.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import { WaPricingModel } from '../../../waPricing.model';
import { campaignDetail } from '../../campaignService';
import { audiencePeople, type AudiencePart } from '../../campaignAudiencePeople';
import { checkAudience, type CheckInput } from '../../campaignCheck';
import { campaignResolvers } from '../../campaign.resolver';
import { forgetCampaignSettings, updateCampaignSettings } from '../../campaignSettings.service';
import { runAppTick } from '../../campaignTick';
import { forgetExclusions } from '../../app/app.gate';
import { campaignOf, launch, popup, rowsOf } from '../../app/__tests__/helpers';
import { launchEmailCampaign, saveEmailCampaign } from '../../email/email.service';
import { forgetWalletChecks } from '../../whatsapp/whatsapp.engine';
import { launchWhatsappCampaign, retryWhatsappCampaign, whatsappCampaignById } from '../../whatsapp/whatsapp.service';
import { forgetWallet } from '../../whatsapp/whatsapp.wallet';
import { MJML, ago, emailRows, mailServer, member, memberList, runEmail, runWhatsapp, waRows } from '../helpers';
import { aisensyCampaign, aisensyTemplate, draftWhatsapp, wallet } from '../whatsappHelpers';

/**
 * Somebody taken out of an audience by hand, or added over the reason that left
 * them out: what the check says, who the list shows, and who is then written to.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

let mail: ReturnType<typeof mailServer>;
beforeEach(() => {
  forgetCampaignSettings();
  forgetExclusions();
  forgetWallet();
  forgetWalletChecks();
  mail = mailServer();
  jest.mocked(listCampaigns).mockResolvedValue([aisensyCampaign()]);
  jest.mocked(listTemplates).mockResolvedValue([aisensyTemplate()]);
  jest.mocked(aisensyWallet).mockResolvedValue(wallet());
});
afterEach(() => {
  mail.restore();
  jest.restoreAllMocks();
});

type Person = { _id: Types.ObjectId };
const key = (user: Person, type = 'USER') => `${type}:${String(user._id)}`;
const ALL = { kind: 'ALL_USERS' as const };
const ask = (over: Partial<CheckInput> = {}): CheckInput => ({ channel: 'EMAIL', audience: ALL, ...over });
const listed = async (input: CheckInput, part: AudiencePart, hide = false) => (await audiencePeople(input, part, null, hide)).rows;
const leads = () => audienceListService.createCrm({ name: 'Leads', owner: 'Asha', definition: define(['VENUE_LEAD', 'HOST_LEAD', 'WA_USER_LEAD']) });

describe('taken out', () => {
  it('somebody gets no email, the check counts them, and they can be put back', async () => {
    const ana = await member({ email: 'ana@x.com', first_name: 'Ana' });
    await member({ email: 'bo@x.com', first_name: 'Bo' });
    const audience = { ...ALL, removed: [key(ana)] };
    expect(await checkAudience(ask({ audience }))).toMatchObject({ total: 2, reachable: 1, forced: 0, skips: [{ reason: 'REMOVED', count: 1 }] });
    expect(await listed(ask({ audience }), 'LEFT_OUT')).toEqual([
      { id: `0:${key(ana)}`, key: key(ana), person_type: 'USER', name: 'Ana', address: 'ana@x.com', reason: 'REMOVED', forced: false, can_force: false },
    ]);

    const draft = await saveEmailCampaign({ name: 'October drop', audience, subject: 'News', body: MJML }, null);
    expect((await campaignDetail('EMAIL', draft.campaign_id)) as unknown).toMatchObject({ email: { audience: { kind: 'ALL_USERS', removed: [key(ana)], forced: [] } } });
    await launchEmailCampaign(draft.campaign_id, null);
    await runEmail(draft.campaign_id);
    expect(mail.to()).toEqual(['bo@x.com']);
    expect((await emailRows(draft.campaign_id)).map(({ email, status, reason_code }) => [email, status, reason_code])).toEqual([
      ['ana@x.com', 'SKIPPED', 'REMOVED'],
      ['bo@x.com', 'SENT', ''],
    ]);
  });

  it('a saved draft says who, until it is saved without them', async () => {
    const ana = await member({ email: 'ana@x.com' });
    const input = { name: 'October drop', subject: 'News', body: MJML };
    const draft = await saveEmailCampaign({ ...input, audience: { ...ALL, removed: [key(ana)] } }, null);
    const again = await saveEmailCampaign({ ...input, id: draft.campaign_id, audience: ALL }, null);
    expect([...(again.removed_people ?? [])]).toEqual([]);
  });

  it('nobody else gets it at the address they would have had', async () => {
    const ana = await member({ email: 'same@x.com', first_name: 'Ana', phone: '9876500001' });
    const twin = await venue('Twin', { contacts: [contact({ name: 'Twin', email: 'same@x.com', mobile_number: '9876500001' })] });
    const list = await leads();
    const taken = { kind: 'LIST' as const, list_id: list.id, removed: [key(twin, 'VENUE_LEAD')] };
    await venue('Triplet', { contacts: [contact({ name: 'Triplet', email: 'same@x.com', mobile_number: '9876500001' })] });
    for (const channel of ['EMAIL', 'WHATSAPP', 'POPUP'] as const) {
      const check = await checkAudience(ask({ channel, audience: taken }));
      expect([channel, check.reachable, check.skips]).toEqual([channel, 0, [{ reason: 'DUPLICATE', count: 1 }, { reason: 'REMOVED', count: 1 }]]);
    }
    // One account is behind them both.
    expect(await checkAudience(ask({ channel: 'POPUP', audience: taken }))).toMatchObject({ accounts: 1 });
    expect(await checkAudience(ask({ audience: { ...taken, removed: [key(ana)] } }))).toMatchObject({ reachable: 1 });
  });

  it('somebody who had nothing to be written to on holds nobody’s place', async () => {
    const silent = await member({ email: null, first_name: 'Silent' });
    await member({ email: 'bo@x.com', first_name: 'Bo' });
    expect(await checkAudience(ask({ audience: { ...ALL, removed: [key(silent)] } }))).toMatchObject({ reachable: 1, skips: [{ reason: 'REMOVED', count: 1 }] });
  });

  it('nor does somebody with no account, in the app', async () => {
    await member({ email: 'bo@x.com', first_name: 'Bo' });
    await venue('Bo', { contacts: [contact({ name: 'Bo', email: 'bo@x.com' })] });
    const stray = await venue('Stray', { contacts: [contact({ name: 'Stray', email: 'stray@x.com' })] });
    await venue('Other', { contacts: [contact({ name: 'Other', email: 'other@x.com' })] });
    const list = await leads();
    const audience = { kind: 'LIST' as const, list_id: list.id, removed: [key(stray, 'VENUE_LEAD')] };
    expect(await checkAudience(ask({ channel: 'POPUP', audience }))).toMatchObject({ total: 3, reachable: 1, no_account: 2, skips: [{ reason: 'NO_ACCOUNT', count: 2 }] });
  });

  it('a typed-in number is taken out by the number', async () => {
    const numbers = [{ name: 'Dev', extension: '91', number: '9876500001' }, { name: 'Eve', extension: '91', number: '9876500002' }, { name: 'Bad', extension: '', number: '1' }];
    const audience = { kind: 'NUMBERS' as const, numbers, removed: ['CONTACT:919876500001'] };
    expect((await listed(ask({ channel: 'WHATSAPP', audience }), 'REACHED')).map(({ name, key: who }) => [name, who])).toEqual([['Eve', 'CONTACT:919876500002']]);
    const left = await listed(ask({ channel: 'WHATSAPP', audience }), 'LEFT_OUT');
    // What is no number cannot be named, so nothing can be done with it.
    expect(left.map(({ name, key: who, reason, can_force }) => [name, who, reason, can_force])).toEqual([
      ['Bad', '', 'INVALID_NUMBER', false],
      ['Dev', 'CONTACT:919876500001', 'REMOVED', false],
    ]);
  });

  it('somebody is not shown a popup when they open the app, however it is live', async () => {
    const ana = await member({ first_name: 'Ana' });
    const id = await launch(popup({ audience: { ...ALL, removed: [key(ana)] }, devices: null })).catch((error: Error) => error.message);
    expect(id).toBe('Nobody in this audience can be reached in the app. Check the devices, and the lists that are left out.');

    const bo = await member({ first_name: 'Bo' });
    const live = await launch(popup({ audience: { ...ALL, removed: [key(ana)] } }));
    await runAppTick();
    const opens = async (user: Person) => (await appPopupService.activeFor(String(user._id), 'ANDROID', 'ANDROID'))?.name ?? null;
    expect([await opens(ana), await opens(bo)]).toEqual([null, 'Diwali popup']);
    expect((await rowsOf(live)).map(({ name, status, reason_code }) => [name, status, reason_code])).toEqual([
      ['Ana', 'SKIPPED', 'REMOVED'],
      ['Bo', 'SENT', ''],
    ]);
    // Whoever joins later is still taken in.
    const cy = await member({ first_name: 'Cy' });
    expect(await opens(cy)).toBe('Diwali popup');
    expect((await campaignOf(live)).removed_people).toEqual([key(ana)]);
  });
});

describe('added over a reason', () => {
  it('somebody past the email limit, in a list that is left out, or with an address that failed its check is written to', async () => {
    await updateCampaignSettings({ email_cap_count: 1 });
    const capped = await member({ email: 'capped@x.com', first_name: 'Capped', city: 'Delhi' });
    const out = await member({ email: 'out@x.com', first_name: 'Out', city: 'Goa' });
    const stopped = await member({ email: 'stopped@x.com', first_name: 'Stopped', city: 'Goa' });
    await EmailCampaignRecipientModel.create({ campaign_id: 'earlier', key: 'k', slot: 'capped@x.com', email: 'capped@x.com', person_type: 'USER', status: 'SENT', sent_at: ago(1_000) });
    await MailPreferenceModel.create({ email: 'stopped@x.com', opted_out: ['marketing'] });
    const audience = { ...ALL, exclude_list_ids: [(await memberList('Goa')).id] };
    expect((await listed(ask({ audience }), 'LEFT_OUT')).map(({ name, reason, can_force }) => [name, reason, can_force])).toEqual([
      ['Capped', 'RECENTLY_MESSAGED', true],
      ['Out', 'EXCLUDED', true],
      ['Stopped', 'EXCLUDED', true],
    ]);

    const forced = { ...audience, forced: [key(capped), key(out), key(stopped)] };
    expect(await checkAudience(ask({ audience: forced }))).toMatchObject({ reachable: 2, forced: 2, skips: [{ reason: 'OPTED_OUT', count: 1 }] });
    // Added, and still left out: their own word stands, and nothing more can be done.
    expect(await listed(ask({ audience: forced }), 'LEFT_OUT')).toEqual([expect.objectContaining({ name: 'Stopped', reason: 'OPTED_OUT', forced: true, can_force: false })]);

    const draft = await saveEmailCampaign({ name: 'October drop', audience: forced, subject: 'News', body: MJML }, null);
    await launchEmailCampaign(draft.campaign_id, null);
    await runEmail(draft.campaign_id);
    expect(mail.to().sort()).toEqual(['capped@x.com', 'out@x.com']);
  });

  it('a lead whose address failed its check is written to on it, and one with no address is not', async () => {
    const wrong = await venue('Wrong', { contacts: [contact({ name: 'Wrong', email: 'wrong@x.com' })] });
    const none = await venue('None', { contacts: [contact({ name: 'None', mobile_number: '9876500001' })] });
    await EmailVerificationModel.create({ email: 'wrong@x.com', status: 'INVALID', source: 'SINGLE', checked_by: { id: 'u' } });
    const audience = { kind: 'LIST' as const, list_id: (await leads()).id };
    const before = await listed(ask({ audience }), 'LEFT_OUT');
    expect(before.map(({ reason, can_force }) => [reason, can_force]).sort()).toEqual([['INVALID_EMAIL', true], ['NO_EMAIL', false]].sort());
    const forced = { ...audience, forced: [key(wrong, 'VENUE_LEAD'), key(none, 'VENUE_LEAD')] };
    expect((await listed(ask({ audience: forced }), 'REACHED')).map(({ address, forced: added }) => [address, added])).toEqual([['wrong@x.com', true]]);
    expect(await checkAudience(ask({ audience: forced }))).toMatchObject({ reachable: 1, forced: 1, skips: [{ reason: 'NO_EMAIL', count: 1 }] });
  });

  it('on WhatsApp: past the weekly limit, not on WhatsApp, with no name — and never past their own word', async () => {
    await WaPricingModel.create({ singleton_key: 'whatsapp', marketing_weekly_cap: 1 });
    const over = await waLead('919876500001', { name: 'Over' });
    const absent = await waLead('919876500002', { name: 'Absent', number_status: 'NOT_ON_WHATSAPP' });
    const nameless = await waLead('919876500003', { name: '', push_name: '' });
    const flagged = await waLead('919876500004', { name: 'Flagged', number_status: 'NOT_ON_WHATSAPP', do_not_campaign: true });
    const stopped = await waLead('919876500005', { name: 'Stopped' });
    const elsewhere = await venue('Elsewhere', { contacts: [contact({ name: 'Elsewhere', mobile_number: '9876500004' })] });
    await WaCampaignRecipientModel.create({ campaign_id: 'c', destination: '919876500001', status: 'SENT' });
    await WaPreferenceModel.create({ destination: '919876500005', opted_out: ['marketing'] });
    const wa = [over, absent, nameless, flagged, stopped].map((lead) => key(lead, 'WA_USER_LEAD'));
    const audience = { kind: 'LIST' as const, list_id: (await leads()).id, forced: [...wa, key(elsewhere, 'VENUE_LEAD')] };
    const input = ask({ channel: 'WHATSAPP', audience });
    expect((await listed(input, 'REACHED')).map(({ address, forced }) => [address, forced]).sort()).toEqual([
      ['919876500001', true],
      ['919876500002', true],
      ['919876500003', true],
    ]);
    expect((await listed(input, 'LEFT_OUT')).map(({ name, reason, can_force }) => [name, reason, can_force]).sort()).toEqual([
      ['Elsewhere', 'DO_NOT_CAMPAIGN', false],
      ['Flagged', 'DO_NOT_CAMPAIGN', false],
      ['Stopped', 'OPTED_OUT', false],
    ]);
  });

  it('nobody is sent an empty variable for being added', async () => {
    const lead = await waLead('919876500003', { name: '', push_name: '' });
    const audience = { kind: 'LIST' as const, list_id: (await leads()).id, forced: [key(lead, 'WA_USER_LEAD')] };
    expect(await checkAudience(ask({ channel: 'WHATSAPP', audience, template_params: ['Hi {{first_name}}'] }))).toMatchObject({ reachable: 0, skips: [{ reason: 'MISSING_VARIABLE', count: 1 }] });
  });

  it('in the app: on none of the chosen devices, and never to a closed account', async () => {
    const ios = await member({ first_name: 'Ios', platforms: ['IOS'] });
    const shut = await member({ first_name: 'Shut', status: 'INACTIVE' });
    const people = { kind: 'PEOPLE' as const, people: [String(ios._id), String(shut._id)] };
    const input = (forced: string[]) => ask({ channel: 'NOTIFICATION' as const, devices: ['ANDROID'], audience: { ...people, forced } });
    expect((await listed(input([]), 'LEFT_OUT')).map(({ name, reason, can_force, address }) => [name, reason, can_force, address])).toEqual([
      ['Ios', 'NO_DEVICE', true, ''],
      ['Shut', 'ACCOUNT_INACTIVE', false, ''],
    ]);
    expect(await checkAudience(input([key(ios), key(shut)]))).toMatchObject({ reachable: 1, forced: 1, without_push: 1, skips: [{ reason: 'ACCOUNT_INACTIVE', count: 1 }] });
  });
});

describe('a WhatsApp campaign', () => {
  const sending = () => jest.spyOn(aisensyService, 'send').mockResolvedValue({ ok: true, submitted_message_id: 'm', message: 'ok' });

  it('is sent as it was picked, and a retry and the next run are too', async () => {
    const send = sending();
    const ana = await member({ first_name: 'Ana', phone: '9876500001', email: 'a@x.com' });
    const bo = await member({ first_name: 'Bo', phone: '9876500002', email: 'b@x.com' });
    await member({ first_name: 'Cy', phone: '9876500003', email: 'c@x.com' });
    send.mockRejectedValueOnce(new Error('Refused'));
    const list = await memberList();
    const draft = await draftWhatsapp({
      audience: { kind: 'LIST', list_id: list.id, exclude_list_ids: [], removed: [key(ana)], forced: [key(bo)] },
      repeat_every_days: 7,
    });
    await launchWhatsappCampaign(draft.campaign_id, null);
    const first = await runWhatsapp(draft.campaign_id);
    expect((await waRows(first.campaign_id)).map(({ name, status, reason_code, reason }) => [name, status, reason_code, reason])).toEqual([
      ['Ana', 'SKIPPED', 'REMOVED', 'Taken out of this campaign by hand'],
      ['Bo', 'FAILED', '', 'Refused'],
      ['Cy', 'SENT', '', ''],
    ]);

    await retryWhatsappCampaign(await whatsappCampaignById(first.campaign_id));
    await runWhatsapp(first.campaign_id);
    expect((await waRows(first.campaign_id)).map(({ name, status }) => [name, status])).toEqual([['Ana', 'SKIPPED'], ['Bo', 'SENT'], ['Cy', 'SENT']]);
    expect(send.mock.calls.map(([message]) => message.destination)).not.toContain('919876500001');

    const next = await WaCampaignModel.findOne({ series_id: first.series_id, status: 'SCHEDULED' }).lean();
    expect(next).toMatchObject({ removed_people: [key(ana)], forced_people: [key(bo)] });
  });
});

describe('the list', () => {
  const { Query } = campaignResolvers;
  const as = (...roles: string[]) => makeContext({ roles });

  it('is searched, filtered, sorted and paged', async () => {
    for (const name of ['Asha', 'Bina', 'Chand']) await member({ first_name: name, email: `${name.toLowerCase()}@x.com` });
    await member({ first_name: 'Dev', email: null });
    const page = (part: AudiencePart, query: object) => audiencePeople(ask(), part, query, false);
    expect((await page('REACHED', { search: 'BINA@' })).rows.map(({ name }) => name)).toEqual(['Bina']);
    expect(await page('REACHED', { page: 2, page_size: 2 })).toMatchObject({ total: 3, page: 2, page_size: 2, rows: [{ name: 'Chand' }] });
    expect((await page('REACHED', { sort_by: 'name', sort_dir: 'desc' })).rows.map(({ name }) => name)).toEqual(['Chand', 'Bina', 'Asha']);
    expect((await page('LEFT_OUT', { filters: [{ field: 'reason', op: 'in', values: ['NO_EMAIL'] }] })).total).toBe(1);
    expect((await page('LEFT_OUT', { filters: [{ field: 'reason', op: 'in', values: ['OPTED_OUT'] }] })).total).toBe(0);
    expect((await page('REACHED', { filters: [{ field: 'forced', op: 'is_true' }] })).total).toBe(0);
  });

  it('hides a lead’s address from a seat that may not read the CRM, and finds nobody by it', async () => {
    await venue('Clay Studio', { contacts: [contact({ name: 'Asha', email: 'asha@studio.com', mobile_number: '9876500001' })] });
    const args = { ...ask({ audience: { kind: 'LIST', list_id: (await leads()).id } }), part: 'REACHED' as const };
    const seen = await Query.campaignAudiencePeople(null, args, as('SUPER_ADMIN'));
    expect(seen.rows[0].address).toBe('asha@studio.com');
    const hidden = await Query.campaignAudiencePeople(null, args, as('MARKETING_MANAGER'));
    expect(hidden.rows[0].address).not.toContain('asha@studio');
    expect(JSON.stringify(hidden.rows)).not.toContain('asha@studio');
    expect((await Query.campaignAudiencePeople(null, { ...args, query: { search: 'studio.com' } }, as('MARKETING_MANAGER'))).total).toBe(0);
    expect((await Query.campaignAudiencePeople(null, { ...args, query: { search: 'studio.com' } }, as('SUPER_ADMIN'))).total).toBe(1);
  });

  it('shows an account’s own address to whoever sends to it, and hides one that was found on a lead', async () => {
    await member({ first_name: 'Own', email: 'own@x.com' });
    await member({ first_name: 'Ana', email: null, phone: '9876500001' });
    await venue('Clay Studio', { contacts: [contact({ name: 'Ana', email: 'ana@studio.com', mobile_number: '9876500001' })] });
    const args = { ...ask(), part: 'REACHED' as const };
    const seen = async (role: string) => (await Query.campaignAudiencePeople(null, args, as(role))).rows.map(({ name, address }) => [name, address]);
    expect(await seen('SUPER_ADMIN')).toEqual([['Ana', 'ana@studio.com'], ['Own', 'own@x.com']]);
    const [[, found], own] = await seen('MARKETING_MANAGER');
    expect(own).toEqual(['Own', 'own@x.com']);
    expect(found).not.toContain('ana@studio');
  });

  it.each([
    ['EMAIL', ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'], ['COMMUNICATIONS_MANAGER', 'MARKETING_EDITOR', 'CRM_MANAGER', 'USER']],
    ['WHATSAPP', ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'COMMUNICATIONS_MANAGER'], ['MARKETING_EDITOR', 'CRM_MANAGER', 'USER']],
  ] as const)('of %s people is for the seats that send it', async (channel, may, mayNot) => {
    const args = { ...ask({ channel }), part: 'REACHED' as const };
    for (const role of may) await expect(Query.campaignAudiencePeople(null, args, as(role))).resolves.toMatchObject({ total: 0 });
    for (const role of mayNot) await expect(Query.campaignAudiencePeople(null, args, as(role))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Query.campaignAudiencePeople(null, args, makeContext())).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
  });

  it('of leads needs a seat that works with leads, and a post has none', async () => {
    const list_id = (await leads()).id;
    const args = { ...ask({ audience: { kind: 'LIST', list_id } }), part: 'LEFT_OUT' as const };
    await expect(Query.campaignAudiencePeople(null, args, as('CITY_ADMIN'))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Query.campaignAudiencePeople(null, { ...args, audience: { ...ALL, exclude_list_ids: [list_id] } }, as('CITY_ADMIN'))).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Query.campaignAudiencePeople(null, { ...ask({ channel: 'INSTAGRAM' }), part: 'REACHED' }, as('SUPER_ADMIN'))).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('is of what the message would be, as it would be sent', async () => {
    await waLead('919876500003', { name: '', push_name: '' });
    const audience = { kind: 'LIST' as const, list_id: (await leads()).id };
    expect(await listed(ask({ channel: 'WHATSAPP', audience }), 'REACHED')).toEqual([]);
    expect(await listed(ask({ channel: 'WHATSAPP', audience, include_unnamed: true }), 'REACHED')).toHaveLength(1);
  });
});
