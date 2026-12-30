jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import mongoose, { Types } from 'mongoose';
import { ExpoPushTokenModel, PushSubscriptionModel } from '@modules/engagement/notification/notification.model';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { WaMessageLogModel } from '@modules/platform/whatsapp/waMessageLog.model';
import { UserModel } from '@modules/access/user/user.model';
import { NewsletterSubscriberModel } from '@modules/crm/newsletter/newsletter.model';
import { HostLeadModel } from '@modules/crm/crm/crm.model';
import { AudienceListModel } from '../../../audienceList.model';
import { audienceListService } from '../../../audienceList.service';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import { WaPricingModel } from '../../../waPricing.model';
import { contact, define, host, venue, waLead } from '../../../crmAudience/__tests__/fixtures';
import { cleanAudience, drawsOnLeads, audienceSnapshot } from '../../campaignAudience';
import { checkAudience, type CheckInput } from '../../campaignCheck';
import { accountsBehind, exclusionOf, peopleOf, type CampaignPerson } from '../../campaignPeople';
import { forgetCampaignSettings, updateCampaignSettings } from '../../campaignSettings.service';
import { CAMPAIGN_AUDIENCE_KINDS, type CampaignDevice } from '../../campaign.types';
import { setPromotionalPush } from '@modules/content/marketingConsent/pushPreference.service';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { whatsappPreferenceService } from '@modules/platform/whatsapp/whatsapp.preference.service';
import { appPlan } from '../../reach/app.reach';
import { paramsFor, whatsappDetails, whatsappPlan } from '../../reach/whatsapp.reach';
import type { ReachPlan } from '../../reach/reach.types';
import { ago, member, memberList, subscriber } from '../helpers';

/**
 * Who a campaign reaches on each channel, and why it leaves the others out — the
 * plan the audience check counts and the send is made from.
 */

beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => forgetCampaignSettings());

const nobodyExcluded = () => false;
const leadList = (over: Parameters<typeof define> = [['VENUE_LEAD', 'HOST_LEAD', 'WA_USER_LEAD']], name = 'Leads') =>
  audienceListService.createCrm({ name, owner: 'Asha', definition: define(...over) });
const byName = (people: readonly CampaignPerson[]) => [...people].sort((a, b) => a.name.localeCompare(b.name));
const told = (plan: ReachPlan) => ({
  send: plan.send.map(({ name, address }) => `${name} ${address}`).sort(),
  skip: plan.skip.map(({ name, reason }) => `${name} ${reason}`).sort(),
});

describe('who an audience holds', () => {
  it('accounts, in full', async () => {
    const user = await UserModel.create({
      auth: { email: 'ANA@x.com', phone: { extension: '+91', number: '9876500001' } },
      profile: { first_name: ' Ana ', last_name: 'Rao', city: 'Pune', state: 'MH' },
      communication: { whatsapp: { extension: '+65', number: '91234567' } },
      metadata: { status: 'ACTIVE', role_keys: ['USER'] },
      activity: { platforms: ['IOS'] },
    });
    const list = await memberList();
    const [person] = await peopleOf({ kind: 'LIST', list_id: list.id });
    expect(person).toEqual({
      type: 'USER',
      id: user._id,
      name: 'Ana Rao',
      first_name: 'Ana',
      last_name: 'Rao',
      city: 'Pune',
      state: 'MH',
      area: '',
      emails: [{ address: 'ana@x.com', name: 'Ana Rao' }],
      // The number they gave for WhatsApp, before the one they sign in with.
      whatsapp: '6591234567',
      whatsapp_name: 'Ana Rao',
      has_number: true,
      active: true,
      platforms: ['IOS'],
      consent: null,
    });
  });

  it('leads of every kind, as their contacts say', async () => {
    const lead = await venue('Clay Studio', { contacts: [contact({ name: 'Asha Rao', email: 'A@x.com', mobile_number: '98765 00001' }), contact({ name: 'Bina', email: 'b@x.com', whatsapp_number: '+65 9123 4567' })] });
    const phone = await waLead('919876500009', { name: '', push_name: 'Dev Shah', city: 'Ghaziabad', area: 'Indirapuram', state: 'UP', do_not_campaign: true, number_status: 'ON_WHATSAPP' });
    const people = byName(await peopleOf({ kind: 'LIST', list_id: (await leadList()).id }));
    expect(people[0]).toMatchObject({
      type: 'VENUE_LEAD',
      id: lead._id,
      name: 'Clay Studio',
      first_name: 'Bina',
      city: 'Pune',
      emails: [{ address: 'a@x.com', name: 'Asha Rao' }, { address: 'b@x.com', name: 'Bina' }],
      whatsapp: '6591234567',
      whatsapp_name: 'Bina',
      has_number: true,
      active: true,
      consent: null,
    });
    expect(people[1]).toMatchObject({ type: 'WA_USER_LEAD', id: phone._id, name: 'Dev Shah', first_name: 'Dev', last_name: 'Shah', city: 'Ghaziabad', area: 'Indirapuram', state: 'UP', emails: [], whatsapp: '919876500009', consent: { do_not_campaign: true, number_status: 'ON_WHATSAPP' } });
  });

  it('a lead with no contact at all is still somebody in the audience', async () => {
    const lead = await host('Nobody');
    await HostLeadModel.collection.updateOne({ _id: lead._id }, { $unset: { contacts: 1 } });
    const [person] = await peopleOf({ kind: 'LIST', list_id: (await leadList()).id });
    expect(person).toMatchObject({ name: 'Nobody', first_name: 'Nobody', emails: [], whatsapp: '', has_number: false });
  });

  it('an account stored with nothing but its id is one nothing can be sent to', async () => {
    const _id = new Types.ObjectId();
    await UserModel.collection.insertOne({ _id } as never);
    const [person] = await peopleOf({ kind: 'PEOPLE', people: [String(_id)] });
    expect(person).toMatchObject({ type: 'USER', id: _id, name: '', emails: [], whatsapp: '', has_number: false, active: false, platforms: [] });
  });

  it('every active account, the newsletter, accounts picked by hand, and typed numbers', async () => {
    const ana = await member({ email: 'ana@x.com', first_name: 'Ana' });
    await member({ email: 'shut@x.com', status: 'INACTIVE' });
    await subscriber('News@x.com');
    await NewsletterSubscriberModel.create({ email: 'gone@x.com', unsubscribed_at: new Date() });
    expect((await peopleOf({ kind: 'ALL_USERS' })).map((person) => person.name)).toEqual(['Ana']);
    expect((await peopleOf({ kind: 'SUBSCRIBERS' })).map((person) => [person.type, person.emails[0].address])).toEqual([['SUBSCRIBER', 'news@x.com']]);
    expect((await peopleOf({ kind: 'PEOPLE', people: [String(ana._id), 'not-an-id'] })).map((person) => person.name)).toEqual(['Ana']);
    expect(await peopleOf({ kind: 'PEOPLE' })).toEqual([]);
    expect(await peopleOf({ kind: 'NUMBERS', numbers: [{ name: 'Dev Shah', extension: '91', number: '9876500001' }] })).toMatchObject([{ type: 'CONTACT', id: null, name: 'Dev Shah', first_name: 'Dev', whatsapp: '919876500001' }]);
    expect(await peopleOf({ kind: 'NUMBERS' })).toEqual([]);
    expect(await peopleOf({ kind: 'FOLLOWERS' })).toEqual([]);
  });

  it('a list that is not there is an error, not nobody', async () => {
    await expect(peopleOf({ kind: 'LIST', list_id: String(new Types.ObjectId()) })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(peopleOf({ kind: 'LIST' })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('somebody is left out as themselves, or by an address or a number they share', async () => {
    const pune = await member({ email: 'same@x.com', city: 'Pune', phone: '9876500001' });
    await venue('Same Mail', { contacts: [contact({ email: 'same@x.com' })] });
    await venue('Same Number', { contacts: [contact({ mobile_number: '+91 98765 00001' })] });
    await venue('Other', { contacts: [contact({ email: 'other@x.com' })] });
    const isExcluded = await exclusionOf([(await memberList('Pune')).id]);
    const leads = byName(await peopleOf({ kind: 'LIST', list_id: (await leadList()).id }));
    expect(leads.map((person) => [person.name, isExcluded(person)])).toEqual([['Other', false], ['Same Mail', true], ['Same Number', true]]);
    const [account] = await peopleOf({ kind: 'PEOPLE', people: [String(pune._id)] });
    expect(isExcluded(account)).toBe(true);
    const typed = await peopleOf({ kind: 'NUMBERS', numbers: [{ name: 'Same', extension: '91', number: '9876500001' }, { name: 'Other', extension: '91', number: '9876500002' }] });
    expect(typed.map(isExcluded)).toEqual([true, false]);
    expect((await exclusionOf(null))(account)).toBe(false);
  });
});

describe('on WhatsApp', () => {
  const plan = async (over: Partial<Parameters<typeof whatsappPlan>[1]> = {}, list = leadList()) =>
    whatsappPlan(await peopleOf({ kind: 'LIST', list_id: (await list).id }), { isExcluded: nobodyExcluded, cap: 0, ...over });

  /** The numbers it goes to, and why the others are left out. */
  const sendTo = async (over: Partial<Parameters<typeof whatsappPlan>[1]>) => {
    const reached = await plan(over);
    return [reached.send.map(({ address }) => address).sort(), reached.skip.map(({ reason }) => reason).sort()];
  };
  const details = async (params: string[], includeUnnamed = true) => whatsappDetails(await plan({ includeUnnamed, params }), params);

  it('one message per number, and a reason for everybody else', async () => {
    const mobile = (name: string, mobile_number: string, over = {}) => venue(name, { contacts: [contact({ name, mobile_number })], ...over });
    await mobile('Fine', '98765 00001');
    await host('Same', { contacts: [contact({ name: 'Same', whatsapp_number: '+919876500001' })] });
    await mobile('Short', '12345');
    await venue('Silent', { contacts: [contact({ name: 'Silent', email: 'a@x.com' })] });
    await mobile('Left', '9876500002');
    await waLead('919876500003', { name: 'Flagged', do_not_campaign: true });
    await waLead('919876500004', { name: 'Stopped', opted_out_at: new Date() });
    await waLead('919876500005', { name: 'Absent', number_status: 'NOT_ON_WHATSAPP' });
    await waLead('919876500006', { name: '', push_name: '' });
    // Flagged in the CRM under its WhatsApp lead, reached here as a venue.
    await mobile('Flagged Elsewhere', '9876500003');
    await WaPreferenceModel.create({ destination: '919876500002', opted_out: ['marketing'] });

    const told1 = told(await plan());
    expect(told1.send).toEqual(['Fine 919876500001']);
    expect(told1.skip.map((line) => line.trim()).sort()).toEqual(
      ['Absent NOT_ON_WHATSAPP', 'Flagged DO_NOT_CAMPAIGN', 'Flagged Elsewhere DO_NOT_CAMPAIGN', 'Left OPTED_OUT', 'NO_NAME', 'Same DUPLICATE', 'Short INVALID_NUMBER', 'Silent NO_NUMBER', 'Stopped DO_NOT_CAMPAIGN'].sort()
    );
  });

  it('nobody in a list it leaves out, nobody an earlier run reached, and no closed account', async () => {
    await member({ first_name: 'Ana', phone: '9876500001', email: 'ana@x.com' });
    await member({ first_name: 'Bo', phone: '9876500002', email: 'bo@x.com' });
    await member({ first_name: 'Cy', phone: '9876500003', email: 'cy@x.com', status: 'INACTIVE' });
    const reached = told(await plan({ isExcluded: (person) => person.first_name === 'Ana', seen: new Set(['919876500002']) }, memberList()));
    expect(reached).toEqual({ send: [], skip: ['Ana EXCLUDED', 'Bo EARLIER_RUN', 'Cy ACCOUNT_INACTIVE'] });
  });

  it('nobody past the weekly limit, counting campaigns and automatic messages together', async () => {
    await member({ first_name: 'Ana', phone: '9876500001', email: 'ana@x.com' });
    await member({ first_name: 'Bo', phone: '9876500002', email: 'bo@x.com' });
    await WaCampaignRecipientModel.create([
      { campaign_id: 'c', destination: '919876500001', status: 'SENT' },
      { campaign_id: 'c', destination: '919876500002', status: 'FAILED' },
    ]);
    await WaMessageLogModel.create({ event_key: 'x', category: 'marketing', destination: '919876500001', status: 'SENT', holds_slot: false });
    expect(told(await plan({ cap: 2 }, memberList()))).toEqual({ send: ['Bo 919876500002'], skip: ['Ana WEEKLY_CAP'] });
    expect(told(await plan({ cap: 3 }, memberList())).send).toHaveLength(2);
    await WaCampaignRecipientModel.collection.updateMany({}, { $set: { created_at: ago(8 * 86_400_000) } });
    expect(told(await plan({ cap: 2 }, memberList())).send).toHaveLength(2);
  });

  it('whoever has no name too, where it says so, and then with what their fallbacks say', async () => {
    await waLead('919876500001', { name: 'Asha', city: 'Ghaziabad' });
    await waLead('919876500002', { name: '', push_name: '', city: 'Ghaziabad' });
    // A number where a name goes is no name.
    await waLead('919876500003', { name: '+91 98765 00003', push_name: '', city: 'Ghaziabad' });
    await waLead('919876500004', { name: '', push_name: '', do_not_campaign: true });
    expect(await sendTo({})).toEqual([['919876500001'], ['DO_NOT_CAMPAIGN', 'NO_NAME', 'NO_NAME']]);
    expect(await sendTo({ includeUnnamed: true })).toEqual([['919876500001', '919876500002', '919876500003'], ['DO_NOT_CAMPAIGN']]);
    // A message that names them needs something to say instead.
    expect(await sendTo({ includeUnnamed: true, params: ['Hi {{first_name}}'] })).toEqual([['919876500001'], ['DO_NOT_CAMPAIGN', 'MISSING_VARIABLE', 'MISSING_VARIABLE']]);
    expect(await sendTo({ includeUnnamed: true, params: ['Hi {{first_name|there}}'] })).toEqual([['919876500001', '919876500002', '919876500003'], ['DO_NOT_CAMPAIGN']]);
  });

  it('and says how many of them have a name, get a fallback, and have each variable', async () => {
    await waLead('919876500001', { name: 'Asha Rao', city: 'Ghaziabad', area: 'Indirapuram' });
    await waLead('919876500002', { name: '', push_name: '', city: 'Ghaziabad', area: '' });
    await waLead('919876500003', { name: '', push_name: '', city: '', area: '' });
    const counts = [
      { name: 'first_name', count: 1 },
      { name: 'last_name', count: 1 },
      { name: 'full_name', count: 1 },
      { name: 'city', count: 2 },
      { name: 'state', count: 0 },
      { name: 'area', count: 1 },
      { name: 'record_name', count: 1 },
    ];
    expect(await details([])).toEqual({ named: 1, unnamed: 2, fallbacks: 0, variables: counts });
    expect(await details(['Hi {{first_name|there}}'])).toEqual({ named: 1, unnamed: 2, fallbacks: 2, variables: counts });
    // Whoever a variable leaves out still counts for what each variable would reach.
    expect(await details(['{{city}}', '{{first_name|there}}'])).toEqual({ named: 1, unnamed: 1, fallbacks: 1, variables: counts });
    expect(await details([], false)).toMatchObject({ named: 1, unnamed: 0, variables: expect.arrayContaining([{ name: 'city', count: 1 }]) });
  });

  it('nobody a variable of the message would be empty for', async () => {
    await member({ first_name: 'Ana', phone: '9876500001', city: 'Pune', email: 'ana@x.com' });
    const bo = await member({ first_name: 'Bo', phone: '9876500002', email: 'bo@x.com' });
    await UserModel.collection.updateOne({ _id: bo._id }, { $set: { 'profile.city': '' } });
    expect(told(await plan({ params: ['{{first_name}}', 'in {{city}}'] }, memberList()))).toEqual({ send: ['Ana 919876500001'], skip: ['Bo MISSING_VARIABLE'] });
    const [person] = await peopleOf({ kind: 'ALL_USERS' });
    expect(paramsFor(person, ['Hi {{first_name}}'])).toEqual(['Hi Ana']);
    expect(paramsFor(person, ['{{state}}'])).toBeNull();
    expect(paramsFor(person, ['{{state|your state}}', '{{record_name}}'])).toEqual(['your state', 'Ana']);
  });
});

describe('in the app', () => {
  const ALL: CampaignDevice[] = ['WEB', 'ANDROID', 'IOS'];
  const phone = (user_id: Types.ObjectId, platform: string | null) => ExpoPushTokenModel.create({ user_id, token: String(new Types.ObjectId()), platform });
  const browser = (user_id: Types.ObjectId) => PushSubscriptionModel.create({ user_id, endpoint: String(new Types.ObjectId()), p256dh: 'p', auth: 'a' });
  const everybody = async () => peopleOf({ kind: 'LIST', list_id: (await memberList()).id });

  it('only people with an account: a lead with none is never touched, and one with an account is reached as it', async () => {
    const byMail = await member({ email: 'same@x.com', first_name: 'Mail' });
    const byNumber = await member({ email: 'n@x.com', first_name: 'Number', phone: '9876500001' });
    await venue('Has Mail', { contacts: [contact({ email: 'none@x.com' }), contact({ email: 'same@x.com' })] });
    await waLead('919876500001', { name: 'Has Number' });
    await host('Has Nothing', { contacts: [contact({ email: 'stranger@x.com', mobile_number: '9876500002' })] });
    await venue('Same Again', { contacts: [contact({ email: 'same@x.com' })] });
    const people = await peopleOf({ kind: 'LIST', list_id: (await leadList()).id });
    const reach = await appPlan(people, { isExcluded: nobodyExcluded, devices: ALL });
    expect(reach).toMatchObject({ accounts: 2, no_account: 1 });
    expect(reach.send.map(({ address, name, person }) => [address, name, person.type]).sort()).toEqual(
      [
        [String(byMail._id), 'Mail', 'VENUE_LEAD'],
        [String(byNumber._id), 'Number', 'WA_USER_LEAD'],
      ].sort()
    );
    expect(reach.skip.map(({ reason }) => reason).sort()).toEqual(['DUPLICATE', 'NO_ACCOUNT']);
  });

  it('on the devices that were chosen, and says how many each can push to', async () => {
    const android = await member({ email: 'a@x.com', first_name: 'Android' });
    const both = await member({ email: 'b@x.com', first_name: 'Both', platforms: ['IOS'] });
    const web = await member({ email: 'w@x.com', first_name: 'Web', platforms: ['WEB'] });
    await member({ email: 'u@x.com', first_name: 'Unknown' });
    await phone(android._id, 'android');
    await phone(both._id, 'ios');
    await browser(both._id);
    await phone(web._id, null);

    const all = await appPlan(await everybody(), { isExcluded: nobodyExcluded, devices: ALL });
    expect(all.send).toHaveLength(4);
    expect(all).toMatchObject({ push: { WEB: 1, ANDROID: 1, IOS: 1 }, without_push: 2 });

    const ios = await appPlan(await everybody(), { isExcluded: nobodyExcluded, devices: ['IOS'] });
    expect(ios.send.map(({ name }) => name)).toEqual(['Both']);
    expect(ios.skip.map(({ name, reason }) => `${name} ${reason}`).sort()).toEqual(['Android NO_DEVICE', 'Unknown NO_DEVICE', 'Web NO_DEVICE']);
    expect(ios).toMatchObject({ push: { WEB: 0, ANDROID: 0, IOS: 1 }, without_push: 0, accounts: 4 });
  });

  it('still reaches whoever switched offers off for push, without pushing to them', async () => {
    const off = await member({ email: 'off@x.com', first_name: 'Off' });
    const on = await member({ email: 'on@x.com', first_name: 'On' });
    await phone(off._id, 'android');
    await phone(on._id, 'android');
    await setPromotionalPush(String(off._id), false);

    // Android only: the phone still says which device they use, so they stay in the campaign.
    const reach = await appPlan(await everybody(), { isExcluded: nobodyExcluded, devices: ['ANDROID'] });
    expect(reach.send.map(({ name }) => name).sort()).toEqual(['Off', 'On']);
    expect(reach).toMatchObject({ push: { ANDROID: 1 }, without_push: 1 });
  });

  it('an account with no name of its own goes by its lead’s', async () => {
    const user = await member({ email: 'same@x.com' });
    await UserModel.collection.updateOne({ _id: user._id }, { $set: { 'profile.first_name': '' } });
    const shut = await member({ email: 'shut@x.com', status: 'INACTIVE' });
    await UserModel.collection.updateOne({ _id: shut._id }, { $set: { 'profile.first_name': '' } });
    await venue('Clay Studio', { contacts: [contact({ email: 'same@x.com' })] });
    await venue('Shut Studio', { contacts: [contact({ email: 'shut@x.com' })] });
    const reach = await appPlan(await peopleOf({ kind: 'LIST', list_id: (await leadList()).id }), { isExcluded: nobodyExcluded, devices: ALL });
    expect(told(reach)).toEqual({ send: [`Clay Studio ${user._id}`], skip: ['Shut Studio ACCOUNT_INACTIVE'] });
  });

  it('no closed account, and nobody in a list it leaves out', async () => {
    await member({ email: 'a@x.com', first_name: 'Ana' });
    await member({ email: 'b@x.com', first_name: 'Bo', status: 'INACTIVE' });
    const reach = await appPlan(await everybody(), { isExcluded: (person) => person.first_name === 'Ana', devices: ALL });
    expect(told(reach)).toEqual({ send: [], skip: ['Ana EXCLUDED', 'Bo ACCOUNT_INACTIVE'] });
  });

  it('the account behind somebody is their own, or the one their lead has', async () => {
    const ana = await member({ email: 'ana@x.com', first_name: 'Ana' });
    await venue('Ana’s place', { contacts: [contact({ email: 'ana@x.com' })] });
    await venue('Nobody’s place', { contacts: [contact({ email: 'x@x.com' })] });
    const people = [...(await peopleOf({ kind: 'PEOPLE', people: [String(ana._id)] })), ...byName(await peopleOf({ kind: 'LIST', list_id: (await leadList()).id }))];
    const behind = await accountsBehind(people);
    expect(people.map((person) => behind.get(person)?.name ?? null)).toEqual(['Ana', 'Ana', null]);
  });
});

describe('the audience check', () => {
  const check = (over: Partial<CheckInput>) => checkAudience({ channel: 'EMAIL', audience: { kind: 'SUBSCRIBERS' }, ...over });

  it('says who an email reaches and leaves out, by reason', async () => {
    await member({ email: 'a@x.com' });
    await member({ email: null });
    const list = await memberList(undefined, 'Everyone');
    expect(await check({ audience: { kind: 'LIST', list_id: list.id } })).toEqual({
      list_id: list.id,
      list_name: 'Everyone',
      list_kind: 'IN_APP',
      list_mode: 'LIVE',
      total: 2,
      reachable: 1,
      forced: 0,
      skips: [{ reason: 'NO_EMAIL', count: 1 }],
      found: [],
      accounts: 0,
      no_account: 0,
      push: [],
      without_push: 0,
      named: 0,
      unnamed: 0,
      fallbacks: 0,
      variables: [],
      consented: 0,
      without_consent: 1,
      checked_at: expect.any(String),
    });
  });

  it('counts a closed account, and whoever had as many campaign emails as the settings allow', async () => {
    await updateCampaignSettings({ email_cap_count: 1 });
    await member({ email: 'a@x.com' });
    const shut = await member({ email: 'b@x.com', status: 'INACTIVE' });
    await EmailCampaignRecipientModel.create({ campaign_id: 'earlier', key: 'k', slot: 'a@x.com', email: 'a@x.com', person_type: 'USER', status: 'SENT', sent_at: ago(1_000) });
    const people = { kind: 'PEOPLE' as const, people: [String(shut._id), ...(await peopleOf({ kind: 'ALL_USERS' })).map((person) => String(person.id))] };
    expect(await check({ audience: people })).toMatchObject({ total: 2, reachable: 0, skips: [{ reason: 'ACCOUNT_INACTIVE', count: 1 }, { reason: 'RECENTLY_MESSAGED', count: 1 }] });
    // Its own messages are not what the limit counts.
    expect(await check({ audience: people, campaign_id: 'earlier' })).toMatchObject({ reachable: 1 });
  });

  it('names a list from before lists had kinds', async () => {
    const { insertedId } = await AudienceListModel.collection.insertOne({ name: 'Old list', owner: 'Asha', filters: [] } as never);
    expect(await check({ audience: { kind: 'LIST', list_id: String(insertedId) } })).toMatchObject({ list_name: 'Old list', list_kind: 'IN_APP', list_mode: 'LIVE' });
  });

  it('says who WhatsApp reaches, with the weekly limit and the message’s variables', async () => {
    await WaPricingModel.create({ singleton_key: 'whatsapp', marketing_weekly_cap: 1 });
    await member({ first_name: 'Ana', phone: '9876500001', email: 'a@x.com' });
    await member({ first_name: 'Bo', phone: '9876500002', email: 'b@x.com' });
    await WaCampaignRecipientModel.create({ campaign_id: 'c', destination: '919876500002', status: 'SENT' });
    expect(await check({ channel: 'WHATSAPP', audience: { kind: 'ALL_USERS' }, template_params: ['{{first_name}}'] })).toMatchObject({ total: 2, reachable: 1, skips: [{ reason: 'WEEKLY_CAP', count: 1 }], list_kind: null });
    expect(await check({ channel: 'WHATSAPP', audience: { kind: 'NUMBERS', numbers: [{ name: 'Dev', extension: '91', number: '9876500009' }] } })).toMatchObject({ total: 1, reachable: 1 });
  });

  it('says how many of them have no name, once those are asked for', async () => {
    await waLead('919876500001', { name: 'Asha' });
    await waLead('919876500002', { name: '', push_name: '' });
    const audience = { kind: 'LIST' as const, list_id: (await leadList()).id };
    expect(await check({ channel: 'WHATSAPP', audience })).toMatchObject({ total: 2, reachable: 1, named: 1, unnamed: 0, skips: [{ reason: 'NO_NAME', count: 1 }] });
    expect(await check({ channel: 'WHATSAPP', audience, include_unnamed: true, template_params: ['{{first_name|there}}'] })).toMatchObject({ reachable: 2, named: 1, unnamed: 1, fallbacks: 1, skips: [] });
  });

  it('says how many have an account, how many do not, and what each device reaches', async () => {
    const user = await member({ email: 'a@x.com', platforms: ['ANDROID'] });
    await ExpoPushTokenModel.create({ user_id: user._id, token: 't1', platform: 'android' });
    await venue('One', { contacts: [contact({ email: 'a@x.com' })] });
    await venue('Two', { contacts: [contact({ email: 'b@x.com' })] });
    const list = await leadList();
    expect(await check({ channel: 'POPUP', audience: { kind: 'LIST', list_id: list.id }, devices: ['ANDROID', 'IOS'] })).toMatchObject({
      list_kind: 'CRM',
      total: 2,
      reachable: 1,
      accounts: 1,
      no_account: 1,
      push: [{ device: 'ANDROID', count: 1 }, { device: 'IOS', count: 0 }],
      without_push: 0,
    });
    // No device picked yet: every one of them.
    expect((await check({ channel: 'NOTIFICATION', audience: { kind: 'LIST', list_id: list.id }, devices: [] })).push).toHaveLength(3);
  });

  it('has nothing to say about a post, and refuses an audience that is not one', async () => {
    await expect(check({ channel: 'INSTAGRAM' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(check({ audience: { kind: 'LIST', list_id: 'nope' } })).rejects.toMatchObject({ message: 'Pick the audience list to send to' });
  });
});

describe('marketing consent', () => {
  const check = (channel: 'EMAIL' | 'WHATSAPP') => checkAudience({ channel, audience: { kind: 'ALL_USERS' } });
  const bothAsked = async () => {
    await member({ first_name: 'Ana', email: 'ana@x.com', phone: '9876500001' });
    await member({ first_name: 'Bo', email: 'bo@x.com', phone: '9876500002' });
    await mailPreferenceService.apply('ana@x.com', ['marketing'], true, { trigger: 'SETTINGS', confirm: false });
    await whatsappPreferenceService.applyReplyKeyword('919876500001', 'START');
  };

  it.each(['EMAIL', 'WHATSAPP'] as const)('on %s counts who said yes and who never answered, and still sends to both', async (channel) => {
    await bothAsked();
    expect(await check(channel)).toMatchObject({ reachable: 2, consented: 1, without_consent: 1, skips: [] });
  });

  it.each(['EMAIL', 'WHATSAPP'] as const)('on %s leaves out whoever has no yes once the settings ask for one', async (channel) => {
    await bothAsked();
    await updateCampaignSettings({ require_consent: true });
    expect(await check(channel)).toMatchObject({ reachable: 1, consented: 1, without_consent: 0, skips: [{ reason: 'NO_CONSENT', count: 1 }] });
  });

  it('counts nobody’s consent where the channel is inside the app', async () => {
    await bothAsked();
    await updateCampaignSettings({ require_consent: true });
    expect(await checkAudience({ channel: 'NOTIFICATION', audience: { kind: 'ALL_USERS' } })).toMatchObject({ reachable: 2, consented: 0, without_consent: 0 });
  });
});

describe('an audience a campaign is given', () => {
  const ID = String(new Types.ObjectId());
  const clean = (input: Parameters<typeof cleanAudience>[0]) => cleanAudience(input, CAMPAIGN_AUDIENCE_KINDS);
  const refused = (message: string, field: string) => expect.objectContaining({ message, extensions: { code: 'BAD_USER_INPUT', field } });

  it('keeps what it needs', () => {
    const other = String(new Types.ObjectId());
    expect(clean({ kind: 'LIST', list_id: ID, exclude_list_ids: [other, other, ID] })).toEqual({ kind: 'LIST', list_id: ID, exclude_list_ids: [other], removed: [], forced: [] });
    expect(clean({ kind: 'ALL_USERS', list_id: ID })).toEqual({ kind: 'ALL_USERS', list_id: null, exclude_list_ids: [], removed: [], forced: [] });
  });

  it.each([
    [null, 'Pick who this campaign goes to', 'audience'],
    [{ kind: 'NOBODY' as never }, 'Pick who this campaign goes to', 'audience'],
    [{ kind: 'LIST' as const }, 'Pick the audience list to send to', 'audience'],
    [{ kind: 'ALL_USERS' as const, exclude_list_ids: ['x'] }, 'One of the lists to leave out is not a list', 'exclude_list_ids'],
    [{ kind: 'ALL_USERS' as const, exclude_list_ids: Array.from({ length: 21 }, () => String(new Types.ObjectId())) }, 'Leave out at most 20 lists', 'exclude_list_ids'],
  ])('%p is refused', (input, message, field) => {
    expect(() => clean(input)).toThrow(refused(message, field));
  });

  it('that its channel cannot use is refused', () => {
    expect(() => cleanAudience({ kind: 'NUMBERS' }, ['LIST'])).toThrow(refused('Pick who this campaign goes to', 'audience'));
  });

  it('is kept as it was, filters and all', async () => {
    const crm = await leadList([['VENUE_LEAD'], [{ field: 'city', op: 'in', values: ['Pune'] }]], 'Pune venues');
    const out = await memberList('Goa', 'Goa people');
    expect(await audienceSnapshot({ list_id: crm.id, exclude_list_ids: [out.id, ID] })).toEqual({
      list_id: crm.id,
      name: 'Pune venues',
      kind: 'CRM',
      mode: 'LIVE',
      lead_types: ['VENUE_LEAD'],
      search: '',
      filters: [],
      crm_match: 'ALL',
      crm_groups: [{ match: 'ALL', rules: [{ field: 'city', op: 'in', value: null, values: ['Pune'] }] }],
      excluded: [{ list_id: out.id, name: 'Goa people' }],
    });
    expect(await audienceSnapshot({ list_id: out.id, exclude_list_ids: [] })).toMatchObject({ kind: 'IN_APP', filters: [{ field: 'city', op: 'eq', value: 'Goa', values: [] }], crm_groups: [] });
    expect(await audienceSnapshot({ list_id: null, exclude_list_ids: [] })).toMatchObject({ list_id: null, name: '', kind: null, excluded: [] });
    await expect(audienceSnapshot({ list_id: ID, exclude_list_ids: [] })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('of a list stored before most of what it keeps existed reads as it would be used', async () => {
    const { insertedId } = await AudienceListModel.collection.insertOne({ name: 'Old list', owner: 'Asha' } as never);
    const now = new Date();
    await AudienceListModel.collection.updateOne({ _id: insertedId }, { $set: { kind: null, mode: null, lead_types: null, search: null, filters: null, crm_match: null, crm_groups: null, updated_at: now } });
    expect(await audienceSnapshot({ list_id: String(insertedId), exclude_list_ids: [] })).toEqual({
      list_id: String(insertedId),
      name: 'Old list',
      kind: 'IN_APP',
      mode: 'LIVE',
      lead_types: [],
      search: '',
      filters: [],
      crm_match: 'ALL',
      crm_groups: [],
      excluded: [],
    });
    await AudienceListModel.collection.updateOne({ _id: insertedId }, { $set: { filters: [{ field: 'city', op: 'is_set' }] } });
    expect((await audienceSnapshot({ list_id: String(insertedId), exclude_list_ids: [] })).filters).toEqual([{ field: 'city', op: 'is_set', value: null, values: [] }]);
  });

  it('draws on leads when any list it names does', async () => {
    const [crm, accounts] = [await leadList(), await memberList()];
    expect(await drawsOnLeads([accounts.id, null, 'x'])).toBe(false);
    expect(await drawsOnLeads([accounts.id, crm.id])).toBe(true);
    expect(await drawsOnLeads([undefined])).toBe(false);
  });
});
