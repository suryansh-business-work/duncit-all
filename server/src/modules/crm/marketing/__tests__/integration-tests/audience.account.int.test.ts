jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { MailPreferenceModel } from '@modules/content/mailPreference/mailPreference.model';
import { ExpoPushTokenModel } from '@modules/engagement/notification/notification.model';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { AppRecipientModel } from '../../campaigns/app/appCampaignRecipient.model';
import { CAMPAIGN_TOUCHES, campaignTouchIds } from '../../audience.campaigns';
import { audienceMatchesUser, audienceService } from '../../audience.service';
import { AudienceListModel } from '../../audienceList.model';
import { audienceListService } from '../../audienceList.service';
import { EmailCampaignRecipientModel } from '../../emailCampaignRecipient.model';
import { WaCampaignRecipientModel } from '../../waCampaignRecipient.model';
import type { TableFilterInput } from '@utils/table-query';

/**
 * What an account can be asked besides its own plain fields: how it can be
 * reached, what it refused, when it was last used, which partner it is and what
 * campaigns did with it.
 */

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

/** An account exactly as it is stored, with only what the test says. */
async function account(name: string, over: Record<string, unknown> = {}, metadata: Record<string, unknown> = {}) {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({
    _id,
    profile: { first_name: name },
    metadata: { status: 'ACTIVE', role_keys: ['USER'], deleted_at: null, created_at: new Date(), ...metadata },
    auth: {},
    ...over,
  } as never);
  return _id;
}
const phone = (number: string, extension = '+91') => ({ number, extension, is_verified: true });
const whatsapp = (number: string, extension = '+91') => ({ whatsapp: { number, extension, verified_at: null } });

const ask = (field: string, op: string, rest: Partial<TableFilterInput> = {}): TableFilterInput => ({ field, op: op as TableFilterInput['op'], ...rest });
const who = async (...filters: TableFilterInput[]) => {
  const { rows } = await audienceService.table({ filters, page_size: 100, sort_by: 'first_name', sort_dir: 'asc' });
  return rows.map((row) => row.full_name);
};
const yes = (field: string) => who(ask(field, 'is_true'));
const no = (field: string) => who(ask(field, 'is_false'));
const within = (field: string, value: string) => who(ask(field, 'lte', { value }));
const notWithin = (field: string, value: string) => who(ask(field, 'gte', { value }));

describe('how somebody can be reached', () => {
  beforeEach(async () => {
    await account('Both', { auth: { email: 'both@x.com', phone: phone('9876500001') } });
    await account('Mail Only', { auth: { email: 'mail@x.com', phone: null }, communication: whatsapp('') });
    await account('Phone Only', { auth: { phone: phone('9876500002') } });
    await account('Whatsapp Only', { auth: { email: '' }, communication: whatsapp('9876500003') });
    await account('Neither');
  });

  it('an email, a phone, and a number WhatsApp can be given', async () => {
    expect(await yes('has_email')).toEqual(['Both', 'Mail Only']);
    expect(await no('has_email')).toEqual(['Neither', 'Phone Only', 'Whatsapp Only']);
    expect(await yes('has_phone')).toEqual(['Both', 'Phone Only']);
    expect(await no('has_phone')).toEqual(['Mail Only', 'Neither', 'Whatsapp Only']);
    // The login phone is where a WhatsApp goes when no other number was given.
    expect(await yes('has_whatsapp_number')).toEqual(['Both', 'Phone Only', 'Whatsapp Only']);
    expect(await no('has_whatsapp_number')).toEqual(['Mail Only', 'Neither']);
  });

  it('asked anything but yes or no asks nothing', async () => {
    for (const field of ['has_email', 'has_phone', 'has_whatsapp_number', 'email_opted_out', 'whatsapp_opted_out', 'is_host']) {
      expect(await who(ask(field, 'eq', { value: 'yes' }))).toHaveLength(5);
    }
  });
});

describe('what somebody refused', () => {
  it('marketing email, by the address on the account', async () => {
    await account('Left', { auth: { email: 'left@x.com' } });
    await account('Still In', { auth: { email: 'in@x.com' } });
    await account('No Mail');
    expect(await yes('email_opted_out')).toEqual([]);
    await MailPreferenceModel.create({ email: 'left@x.com', opted_out: ['marketing'] });
    await MailPreferenceModel.create({ email: 'in@x.com', opted_out: [] });
    expect(await yes('email_opted_out')).toEqual(['Left']);
    expect(await no('email_opted_out')).toEqual(['No Mail', 'Still In']);
  });

  it('marketing WhatsApp, by the number a message would go to, however the account holds it', async () => {
    await account('Apart', { auth: { phone: phone('9876500001') } });
    await account('Whole', { auth: { phone: phone('919876500002') } });
    await account('Trunk Zero', { auth: { phone: phone('09876500003') } });
    await account('Dubai', { auth: { phone: phone('501234567', '971') } });
    await account('Unknown Country', { auth: { phone: phone('1234567890', '+999') } });
    await account('Still In', { auth: { phone: phone('9876500005') } });
    expect(await yes('whatsapp_opted_out')).toEqual([]);

    const refused = ['919876500001', '919876500002', '919876500003', '971501234567', '9991234567890'];
    await Promise.all(refused.map((destination) => WaPreferenceModel.create({ destination, opted_out: ['marketing'] })));
    await WaPreferenceModel.create({ destination: '919876500005', opted_out: [] });
    expect(await yes('whatsapp_opted_out')).toEqual(['Apart', 'Dubai', 'Trunk Zero', 'Unknown Country', 'Whole']);
    expect(await no('whatsapp_opted_out')).toEqual(['Still In']);
  });

  it('of two numbers, only the one a message would really go to counts', async () => {
    await account('Moved Number', { auth: { phone: phone('9876500001') }, communication: whatsapp('9876500002') });
    await account('Moved And Left', { auth: { phone: phone('9876500003') }, communication: whatsapp('9876500004') });
    await account('Same Digits Elsewhere', { auth: { phone: phone('9876500001', '+1') } });
    await WaPreferenceModel.create({ destination: '919876500001', opted_out: ['marketing'] });
    await WaPreferenceModel.create({ destination: '919876500004', opted_out: ['marketing'] });
    expect(await yes('whatsapp_opted_out')).toEqual(['Moved And Left']);
  });
});

describe('when somebody last used Duncit, and on what', () => {
  beforeEach(async () => {
    await account('Lately', { activity: { last_at: daysAgo(2), platforms: ['IOS', 'WEB'] } });
    await account('Long Ago', { activity: { last_at: daysAgo(60), platforms: ['ANDROID'] } });
    await account('Never');
    await account('Closed', { activity: { last_at: daysAgo(1), platforms: ['IOS'] } }, { deleted_at: new Date() });
  });

  it('in the last so many days, or not in them — never used being not in them', async () => {
    expect(await within('last_active', '7')).toEqual(['Lately']);
    expect(await within('last_active', '90')).toEqual(['Lately', 'Long Ago']);
    expect(await notWithin('last_active', '7')).toEqual(['Long Ago', 'Never']);
    expect(await yes('last_active')).toEqual(['Lately', 'Long Ago']);
    expect(await no('last_active')).toEqual(['Never']);
  });

  it.each(['', '  ', '0', '-3', '1.5', '3651', 'soon'])('%p days is no number of days, and asks nothing', async (value) => {
    expect(await within('last_active', value)).toHaveLength(3);
    expect(await notWithin('last_active', value)).toHaveLength(3);
  });

  it('asked another way, or with no days at all, asks nothing', async () => {
    expect(await who(ask('last_active', 'eq', { value: '7' }))).toHaveLength(3);
    expect(await who(ask('last_active', 'lte'))).toHaveLength(3);
    expect(await within('last_active', '3650')).toEqual(['Lately', 'Long Ago']);
  });

  it('any of the platforms the account was ever used on', async () => {
    expect(await who(ask('platform_used', 'in', { values: ['IOS'] }))).toEqual(['Lately']);
    expect(await who(ask('platform_used', 'in', { values: ['WEB', 'ANDROID'] }))).toEqual(['Lately', 'Long Ago']);
  });
});

describe('who somebody is', () => {
  it('the gender they gave', async () => {
    await account('Asha', { profile: { first_name: 'Asha', gender: 'FEMALE' } });
    await account('Ravi', { profile: { first_name: 'Ravi', gender: 'MALE' } });
    await account('Not Said');
    expect(await who(ask('gender', 'in', { values: ['FEMALE', 'OTHER'] }))).toEqual(['Asha']);
    expect(await who(ask('gender', 'in', { values: ['FEMALE', 'MALE'] }))).toEqual(['Asha', 'Ravi']);
  });

  it.each([
    ['is_host', 'HOST'],
    ['is_venue_owner', 'VENUE_OWNER'],
    ['is_ecomm_partner', 'ECOMM_MANAGER'],
  ])('%s by the role a partner holds', async (field, role) => {
    await account('Partner', {}, { role_keys: ['USER', role] });
    await account('Member', {}, { role_keys: ['USER'] });
    // The pet store's own staff sell no brand of theirs.
    await account('Staff', {}, { role_keys: ['ECOMM_STORE_MANAGER'] });
    expect(await yes(field)).toEqual(['Partner']);
    expect(await no(field)).toEqual(['Member', 'Staff']);
  });
});

describe('what campaigns did with somebody', () => {
  const sentTo = (user_id: Types.ObjectId | null, over: Record<string, unknown> = {}) =>
    WaCampaignRecipientModel.create({ campaign_id: 'w1', slot: new Types.ObjectId().toHexString(), user_id, status: 'SENT', destination: '919876500001', ...over });
  const mailedTo = (person_id: Types.ObjectId, over: Record<string, unknown> = {}) =>
    EmailCampaignRecipientModel.create({
      campaign_id: 'c1',
      key: new Types.ObjectId().toHexString(),
      slot: new Types.ObjectId().toHexString(),
      person_type: 'USER',
      person_id,
      status: 'SENT',
      sent_at: new Date(),
      ...over,
    });

  it('received one by WhatsApp, lately or ever, and only when it really went out', async () => {
    const lately = await account('Lately');
    const longAgo = await account('Long Ago');
    const failed = await account('Failed');
    await account('Never');
    await sentTo(lately);
    await sentTo(lately, { campaign_id: 'w2' });
    await sentTo(longAgo, { created_at: daysAgo(60) });
    await sentTo(failed, { status: 'FAILED' });
    await sentTo(failed, { status: 'SKIPPED', campaign_id: 'w2' });
    // A lead and a typed number have no account.
    await sentTo(null, { lead_type: 'WA_USER_LEAD', lead_id: new Types.ObjectId() });

    expect(await within('campaign_received', '30')).toEqual(['Lately']);
    expect(await notWithin('campaign_received', '30')).toEqual(['Failed', 'Long Ago', 'Never']);
    expect(await yes('campaign_received')).toEqual(['Lately', 'Long Ago']);
    expect(await no('campaign_received')).toEqual(['Failed', 'Never']);
    expect((await campaignTouchIds('RECEIVED', null)).map(String).sort()).toEqual([lately, longAgo].map(String).sort());
    expect((await campaignTouchIds('RECEIVED', 30)).map(String)).toEqual([String(lately)]);
  });

  it('received one by email too, by when it was sent rather than when it was lined up', async () => {
    const mailed = await account('Mailed');
    const waiting = await account('Waiting');
    const longAgo = await account('Long Ago');
    await account('Never');
    await mailedTo(mailed, { created_at: daysAgo(60), sent_at: daysAgo(2) });
    await mailedTo(waiting, { status: 'PENDING', sent_at: null });
    await mailedTo(longAgo, { sent_at: daysAgo(60) });
    // A newsletter address is nobody's account, whatever its id.
    await mailedTo(waiting, { person_type: 'SUBSCRIBER' });

    expect(await within('campaign_received', '30')).toEqual(['Mailed']);
    expect(await yes('campaign_received')).toEqual(['Long Ago', 'Mailed']);
    expect(await no('campaign_received')).toEqual(['Never', 'Waiting']);
  });

  it('got, saw or followed one in the app, on the account it reached, whoever they were in the audience', async () => {
    const shown = await account('Shown');
    const asLead = await account('As Lead');
    const left = await account('Left Out');
    await account('Never');
    const inApp = (user_id: Types.ObjectId | null, over: Record<string, unknown> = {}) =>
      AppRecipientModel.create({ campaign_id: 'a1', channel: 'POPUP', slot: new Types.ObjectId().toHexString(), person_type: 'USER', person_id: user_id, user_id, status: 'SENT', sent_at: new Date(), ...over });
    await inApp(shown, { opened_at: daysAgo(40), last_opened_at: daysAgo(2), clicked_at: daysAgo(2) });
    await inApp(asLead, { person_type: 'VENUE_LEAD', person_id: new Types.ObjectId() });
    await inApp(left, { status: 'SKIPPED', sent_at: null });
    // Somebody with no account was never touched.
    await inApp(null, { person_type: 'VENUE_LEAD', person_id: new Types.ObjectId(), status: 'SKIPPED', sent_at: null });

    expect(await within('campaign_received', '30')).toEqual(['As Lead', 'Shown']);
    expect(await within('campaign_opened', '30')).toEqual(['Shown']);
    expect(await yes('campaign_clicked')).toEqual(['Shown']);
    expect(await no('campaign_received')).toEqual(['Left Out', 'Never']);
  });

  it('opened or clicked one, the last time counting, on whichever channel says so', async () => {
    const mailed = await account('Mailed');
    const again = await account('Again');
    const read = await account('Read');
    const quiet = await account('Quiet');
    await mailedTo(mailed, { opened_at: daysAgo(60), clicked_at: daysAgo(60) });
    await mailedTo(again, { opened_at: daysAgo(60), last_opened_at: daysAgo(1), clicked_at: daysAgo(60), last_clicked_at: daysAgo(1) });
    await sentTo(read, { read_at: daysAgo(2), clicked_at: daysAgo(2) });
    await sentTo(quiet);
    await mailedTo(quiet);

    for (const field of ['campaign_opened', 'campaign_clicked']) {
      expect([field, await yes(field)]).toEqual([field, ['Again', 'Mailed', 'Read']]);
      expect([field, await no(field)]).toEqual([field, ['Quiet']]);
      expect([field, await within(field, '30')]).toEqual([field, ['Again', 'Read']]);
      expect([field, await notWithin(field, '30')]).toEqual([field, ['Mailed', 'Quiet']]);
    }
    expect(await Promise.all(CAMPAIGN_TOUCHES.map(async (kind) => [kind, new Set((await campaignTouchIds(kind, null)).map(String)).size]))).toEqual([
      ['RECEIVED', 4],
      ['OPENED', 3],
      ['CLICKED', 3],
    ]);
  });
});

describe('several at once', () => {
  // Each of these leaves out a set of people. The second used to replace the first,
  // and whoever only the first left out came back.
  it('that each leave people out leave all of them out', async () => {
    const pushed = await account('Push Reachable');
    const booked = await account('Booked');
    const messaged = await account('Messaged');
    await account('None Of Them');
    await ExpoPushTokenModel.create({ user_id: pushed, token: 't1', platform: 'android' });
    await TicketModel.collection.insertOne({ user_id: booked, pod_id: new Types.ObjectId(), ticket_code: 'T1', status: 'VALID', created_at: new Date() } as never);
    await WaCampaignRecipientModel.create({ campaign_id: 'w1', slot: '1', user_id: messaged, status: 'SENT', destination: '919876500001' });

    expect(await who(ask('push_platform', 'eq', { value: 'NONE' }), ask('has_booked', 'is_false'))).toEqual(['Messaged', 'None Of Them']);
    expect(await who(ask('push_platform', 'eq', { value: 'NONE' }), ask('has_booked', 'is_false'), ask('campaign_received', 'is_false'))).toEqual(['None Of Them']);
  });

  it('that each ask for people hold whoever is in all of them, beside the plain filters', async () => {
    const both = await account('Both', { auth: { email: 'b@x.com' }, profile: { first_name: 'Both', city: 'Pune' } }, { role_keys: ['USER', 'HOST'] });
    const elsewhere = await account('Elsewhere', { auth: { email: 'e@x.com' }, profile: { first_name: 'Elsewhere', city: 'Goa' } }, { role_keys: ['USER', 'HOST'] });
    const noMail = await account('No Mail', { profile: { first_name: 'No Mail', city: 'Pune' } }, { role_keys: ['USER', 'HOST'] });
    for (const user_id of [both, elsewhere, noMail]) await WaCampaignRecipientModel.create({ campaign_id: 'w1', slot: String(user_id), user_id, status: 'SENT', destination: '919876500001' });
    expect(await who(ask('campaign_received', 'is_true'), ask('has_email', 'is_true'), ask('is_host', 'is_true'), ask('city', 'eq', { value: 'Pune' }))).toEqual(['Both']);
  });

  it('a field nobody filters by is not a filter, whatever it is called', async () => {
    await account('One');
    expect(await who(ask('constructor', 'is_true'), ask('__proto__', 'is_true'), ask('no_such_field', 'is_true'))).toEqual(['One']);
  });
});

describe('adding and removing by hand', () => {
  const refused = (message: string, code = 'BAD_USER_INPUT') => ({ message, extensions: { code } });
  const list = () => audienceListService.create({ name: 'Members', owner: 'Asha', filters: [{ field: 'is_host', op: 'is_true' }] });

  it('needs somebody who is there to add', async () => {
    const { id } = await list();
    const closed = await account('Closed', {}, { deleted_at: new Date() });
    await expect(audienceListService.addMembers(id, [])).rejects.toMatchObject(refused('Select at least one person to add'));
    await expect(audienceListService.addMembers(id, ['not-an-id'])).rejects.toMatchObject(refused('Select at least one person to add'));
    await expect(audienceListService.addMembers(id, [String(closed)])).rejects.toMatchObject(refused('None of those accounts exist any more'));
    expect((await audienceListService.get(id))?.manual_member_count).toBe(0);
  });

  it('says the list is gone when it goes meanwhile', async () => {
    const { id } = await list();
    const user = String(await account('Asha'));
    const gone = jest.spyOn(AudienceListModel, 'findByIdAndUpdate').mockResolvedValue(null);
    try {
      await expect(audienceListService.addMembers(id, [user])).rejects.toMatchObject(refused('Audience list not found', 'NOT_FOUND'));
      await expect(audienceListService.removeMember(id, user)).rejects.toMatchObject(refused('Audience list not found', 'NOT_FOUND'));
    } finally {
      gone.mockRestore();
    }
  });
});

describe('a saved list', () => {
  it('matches nobody by an id that is not one', async () => {
    expect(await audienceMatchesUser(null, 'not-an-id')).toBe(false);
    expect(await audienceMatchesUser(null, String(await account('Asha')))).toBe(true);
  });

  it('keeps asking as time goes by, and knows each of its people', async () => {
    const user = await account('Asha', { activity: { last_at: daysAgo(6.9), platforms: ['IOS'] } });
    const list = await audienceListService.create({ name: 'This week', owner: 'Asha', filters: [{ field: 'last_active', op: 'lte', value: '7' }, { field: 'platform_used', op: 'in', values: ['IOS'] }] });
    expect(list.member_count).toBe(1);
    expect(await audienceListService.matchesUser(list.id, String(user))).toBe(true);

    await UserModel.collection.updateOne({ _id: user }, { $set: { 'activity.last_at': daysAgo(8) } });
    expect((await audienceListService.get(list.id))?.member_count).toBe(0);
    expect(await audienceListService.matchesUser(list.id, String(user))).toBe(false);
  });

  it('is narrowed by the text it was saved with, wherever it is read', async () => {
    const asha = await account('Asha', { auth: { email: 'asha@x.com' } });
    const ravi = await account('Ravi', { auth: { email: 'ravi@x.com' } });
    const list = await audienceListService.create({ name: 'Ashas', owner: 'Asha', search: '  asha ' });
    expect(list).toMatchObject({ search: 'asha', member_count: 1 });
    expect((await audienceListService.memberIds(list.id)).map(String)).toEqual([String(asha)]);
    expect((await audienceListService.membersTable(list.id, null)).rows.map((row) => row.full_name)).toEqual(['Asha']);
    expect((await audienceListService.candidatesTable(list.id, null)).rows.map((row) => row.full_name)).toEqual(['Ravi']);
    expect(await audienceListService.matchesUser(list.id, String(ravi))).toBe(false);
    expect((await audienceListService.duplicateAsFixed(list.id, 'Frozen')).search).toBe('asha');
  });

  it('refuses a text too long to keep, and saves nothing', async () => {
    await expect(audienceListService.create({ name: 'Long', owner: 'Asha', search: 'x'.repeat(201) })).rejects.toMatchObject({
      message: 'Keep the search under 200 characters',
      extensions: { code: 'BAD_USER_INPUT', field: 'search' },
    });
    expect(await audienceListService.list()).toEqual([]);
  });
});
