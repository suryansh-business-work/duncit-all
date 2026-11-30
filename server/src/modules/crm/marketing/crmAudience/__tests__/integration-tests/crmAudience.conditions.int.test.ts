// No Google key and no env reads: a place is only ever where its Location says it is.
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { CrmDynamicFieldModel } from '@modules/crm/crm/crm.model';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { EmailVerificationModel } from '@modules/crm/emailVerification/emailVerification.model';
import { MailPreferenceModel } from '@modules/content/mailPreference/mailPreference.model';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { logs } from '@observability/log';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { audienceListService } from '../../../audienceList.service';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { WaCampaignRecipientModel } from '../../../waCampaignRecipient.model';
import { NONE_OPTION } from '../../crmAudience.types';
import { ALL_TYPES, account, community, contact, creator, daysAgo, define, holds, host, isIn, no, notIn, rewrite, rule, seller, venue, yes } from '../fixtures';

/**
 * Each question that a plain comparison cannot answer, asked of real leads: the
 * last email check, opt-outs, what was logged, the account behind a lead, what
 * a campaign reached, duplicates, the map and the CRM's own custom fields.
 */

const venues = (...rules: Parameters<typeof define>[1] & object) => holds(define(['VENUE_LEAD'], rules));

describe('what a lead can be reached on', () => {
  it('email, mobile, WhatsApp and website are read off what is stored, blanks being nothing', async () => {
    await venue('Both', { contacts: [contact({ name: 'Blank' }), contact({ email: 'a@x.com', mobile_number: '9876500001', whatsapp_number: '9876500002' })], website: 'https://both.in' });
    await venue('Neither', { contacts: [contact({ email: '', mobile_number: '' })] });
    await venue('Nobody');

    for (const field of ['has_email', 'has_mobile', 'has_whatsapp', 'has_website']) {
      expect(await venues(yes(field))).toEqual(['Both']);
      expect(await venues(no(field))).toEqual(['Neither', 'Nobody']);
    }
  });

  it('a social network is found wherever a lead of any kind keeps it', async () => {
    await venue('Linked', { instagram_link: 'https://instagram.com/linked' });
    await host('Named', { social_links: [{ name: 'Our Instagram', url: 'https://example.com/ig' }] });
    await seller('Market', { marketplace_links: ['https://www.youtube.com/@market'] });
    await creator('Handle', { primary_platform: 'Instagram', handle: '@handle' });
    await creator('No Handle', { primary_platform: 'Instagram', handle: '' });
    await creator('Profile', { profile_links: ['https://www.linkedin.com/in/profile'] });
    await community('Group', { community_link: 'https://fb.com/groups/1' });
    await host('Site Is Facebook', { website: 'https://www.facebook.com/hostpage' });
    await creator('Tube', { primary_platform: 'YouTube', handle: 'tube' });
    await venue('Nothing', { social_links: [{ name: 'Instagram', url: '' }] });

    const on = (field: string) => holds(define(ALL_TYPES, [yes(field)]));
    expect(await on('has_instagram')).toEqual(['Handle', 'Linked', 'Named']);
    expect(await on('has_facebook')).toEqual(['Group', 'Site Is Facebook']);
    expect(await on('has_youtube')).toEqual(['Market', 'Tube']);
    expect(await on('has_linkedin')).toEqual(['Profile']);
    expect(await holds(define(['VENUE_LEAD', 'CREATOR_LEAD'], [no('has_instagram')]))).toEqual(['No Handle', 'Nothing', 'Profile', 'Tube']);
  });
});

describe('email quality', () => {
  const check = (email: string, status: string, over: Record<string, unknown> = {}) =>
    EmailVerificationModel.create({ email, status, source: 'SINGLE', checked_by: { id: 'u1' }, ...over });
  const mail = (name: string, email: string) => venue(name, { contacts: [contact({ email })] });

  beforeEach(async () => {
    await mail('Good', 'good@x.com');
    await mail('Bad', 'bad@x.com');
    await mail('Throwaway', 'tmp@x.com');
    await mail('Shared', 'info@x.com');
    await mail('New', 'new@x.com');
    await venue('No Mail');
    await check('good@x.com', 'INVALID', { created_at: daysAgo(30) });
    await check('good@x.com', 'VERIFIED', { created_at: daysAgo(1) });
    await check('bad@x.com', 'INVALID');
    await check('tmp@x.com', 'RISKY', { is_disposable: true });
    await check('info@x.com', 'VERIFIED', { is_role_account: true });
  });

  it('is the newest check of the address, not any check there ever was', async () => {
    expect(await venues(isIn('email_quality', 'VERIFIED'))).toEqual(['Good', 'Shared']);
    expect(await venues(isIn('email_quality', 'INVALID'))).toEqual(['Bad']);
  });

  it('asks about throwaway and role addresses whatever their verdict', async () => {
    expect(await venues(isIn('email_quality', 'DISPOSABLE'))).toEqual(['Throwaway']);
    expect(await venues(isIn('email_quality', 'ROLE'))).toEqual(['Shared']);
    expect(await venues(isIn('email_quality', 'DISPOSABLE', 'INVALID'))).toEqual(['Bad', 'Throwaway']);
  });

  it('not checked is an address with no check at all, never a lead with no address', async () => {
    expect(await venues(isIn('email_quality', 'NOT_CHECKED'))).toEqual(['New']);
    expect(await venues(isIn('email_quality', 'NOT_CHECKED', 'VERIFIED'))).toEqual(['Good', 'New', 'Shared']);
  });

  it('not in is everybody else, the ones with no address included', async () => {
    expect(await venues(notIn('email_quality', 'INVALID', 'NOT_CHECKED'))).toEqual(['Good', 'No Mail', 'Shared', 'Throwaway']);
  });

  it('a verdict nobody has matches nobody, and its opposite everybody', async () => {
    expect(await venues(isIn('email_quality', 'UNKNOWN'))).toEqual([]);
    expect(await venues(notIn('email_quality', 'UNKNOWN'))).toHaveLength(6);
  });
});

describe('opt-outs', () => {
  it('email: the marketing category only, by any of the lead’s addresses', async () => {
    await venue('Left', { contacts: [contact({ email: 'first@x.com' }), contact({ email: 'left@x.com' })] });
    await venue('Still In', { contacts: [contact({ email: 'in@x.com' })] });
    await venue('No Mail');
    // The flag is the same for everybody until somebody leaves.
    expect(await venues(yes('email_opted_out'))).toEqual([]);

    await MailPreferenceModel.create({ email: 'left@x.com', opted_out: ['marketing'] });
    await MailPreferenceModel.create({ email: 'in@x.com', opted_out: [] });

    expect(await venues(yes('email_opted_out'))).toEqual(['Left']);
    expect(await venues(no('email_opted_out'))).toEqual(['No Mail', 'Still In']);
  });

  it('WhatsApp: by number, however either side typed it', async () => {
    await venue('Left', { contacts: [contact({ mobile_number: '+91 98765-00001' })] });
    await venue('Left On WhatsApp', { contacts: [contact({ mobile_number: '9876500009', whatsapp_number: '098765 00002' })] });
    await venue('Still In', { contacts: [contact({ mobile_number: '9876500003' })] });
    expect(await venues(yes('whatsapp_opted_out'))).toEqual([]);

    await WaPreferenceModel.create({ destination: '919876500001', opted_out: ['marketing'] });
    await WaPreferenceModel.create({ destination: '919876500002', opted_out: ['marketing'] });
    await WaPreferenceModel.create({ destination: '919876500003', opted_out: [] });

    expect(await venues(yes('whatsapp_opted_out'))).toEqual(['Left', 'Left On WhatsApp']);
    expect(await venues(no('whatsapp_opted_out'))).toEqual(['Still In']);
  });
});

describe('activity', () => {
  const log = (type: 'EMAIL' | 'CALL', entity_type: CrmLeadEntityType, entity_id: unknown, created_at: Date, over: Record<string, unknown> = {}) =>
    CommunicationLogModel.create({ type, entity_type, entity_id, created_at, ...over });
  const ever = (field: string) => venues(rule(field, 'ever'));
  const never = (field: string) => venues(rule(field, 'never'));
  const within = (field: string, value: string) => venues(rule(field, 'last_days', { value }));
  const notWithin = (field: string, value: string) => venues(rule(field, 'not_last_days', { value }));

  it('a logged call counts from the call log and from the lead itself, and by when it happened', async () => {
    const logged = await venue('Call Log');
    await venue('On Lead', { activity_log: [{ type: 'CALL', created_at: daysAgo(2) }] });
    await venue('Old', { activity_log: [{ type: 'CALL', created_at: daysAgo(40) }] });
    await venue('Quiet');
    await log('CALL', 'VENUE_LEAD', logged._id, daysAgo(5));

    expect(await ever('last_call')).toEqual(['Call Log', 'Old', 'On Lead']);
    expect(await never('last_call')).toEqual(['Quiet']);
    expect(await within('last_call', '7')).toEqual(['Call Log', 'On Lead']);
    expect(await within('last_call', '3')).toEqual(['On Lead']);
    expect(await notWithin('last_call', '7')).toEqual(['Old', 'Quiet']);
  });

  it('emails, calls and notes are each their own, and any activity is all three', async () => {
    await venue('Called', { activity_log: [{ type: 'CALL', created_at: daysAgo(1) }] });
    await venue('Noted', { activity_log: [{ type: 'NOTE', created_at: daysAgo(1) }] });
    const mailed = await venue('Mailed');
    await log('EMAIL', 'VENUE_LEAD', mailed._id, daysAgo(1));
    // Bookkeeping about a note is not an activity.
    await venue('Audit Only', { activity_log: [{ type: 'NOTE_DELETED', created_at: daysAgo(1) }] });

    expect(await ever('last_call')).toEqual(['Called']);
    expect(await ever('last_email')).toEqual(['Mailed']);
    expect(await ever('last_note')).toEqual(['Noted']);
    expect(await ever('last_activity')).toEqual(['Called', 'Mailed', 'Noted']);
    expect(await never('last_activity')).toEqual(['Audit Only']);
  });

  it('a deleted note is no longer activity', async () => {
    await venue('Deleted', { activity_log: [{ type: 'NOTE', created_at: daysAgo(1), deleted_at: new Date() }] });
    expect(await ever('last_note')).toEqual([]);
    expect(await never('last_activity')).toEqual(['Deleted']);
  });

  it('a reply is only ever an inbound message', async () => {
    const replied = await venue('Replied');
    const wroteTo = await venue('Wrote To');
    await log('EMAIL', 'VENUE_LEAD', replied._id, daysAgo(2), { direction: 'INBOUND' });
    await log('EMAIL', 'VENUE_LEAD', wroteTo._id, daysAgo(2), { direction: 'OUTBOUND' });

    expect(await ever('last_inbound')).toEqual(['Replied']);
    expect(await never('last_inbound')).toEqual(['Wrote To']);
    expect(await within('last_inbound', '1')).toEqual([]);
    expect(await notWithin('last_inbound', '1')).toEqual(['Replied', 'Wrote To']);
  });

  it('a log of one lead type says nothing about a lead of another', async () => {
    const lead = await venue('Venue');
    await log('CALL', 'HOST_LEAD', lead._id, daysAgo(1));
    expect(await ever('last_call')).toEqual([]);
  });

  it('the follow-up is read against today: overdue, today, coming up, set or not', async () => {
    const at = (days: number) => new Date(Date.now() + days * 86_400_000);
    await venue('Overdue', { next_follow_up_date: at(-3) });
    await venue('Today', { next_follow_up_date: new Date() });
    await venue('Soon', { next_follow_up_date: at(3) });
    await venue('Later', { next_follow_up_date: at(30) });
    await venue('None');

    expect(await venues(rule('follow_up', 'overdue'))).toEqual(['Overdue']);
    expect(await venues(rule('follow_up', 'today'))).toEqual(['Today']);
    expect(await venues(rule('follow_up', 'next_days', { value: '7' }))).toEqual(['Soon', 'Today']);
    expect(await venues(rule('follow_up', 'set'))).toEqual(['Later', 'Overdue', 'Soon', 'Today']);
    expect(await venues(rule('follow_up', 'not_set'))).toEqual(['None']);
  });

  it('dates added and changed are ranges and distances from now', async () => {
    const old = await venue('Old');
    await venue('New');
    await rewrite('VENUE_LEAD', old._id, { created_at: daysAgo(90), updated_at: daysAgo(90) });
    const day = (date: Date) => date.toISOString().slice(0, 10);

    expect(await within('created_at', '30')).toEqual(['New']);
    expect(await notWithin('updated_at', '30')).toEqual(['Old']);
    expect(await venues(rule('created_at', 'between', { values: [day(daysAgo(92)), day(daysAgo(88))] }))).toEqual(['Old']);
  });
});

describe('the Duncit account behind a lead', () => {
  beforeEach(async () => {
    await venue('By Mail', { contacts: [contact({ email: 'mail@x.com' })] });
    await venue('By Phone', { contacts: [contact({ mobile_number: '9876500001' })] });
    await venue('By WhatsApp', { contacts: [contact({ whatsapp_number: '9876500002' })] });
    await venue('Closed', { contacts: [contact({ email: 'closed@x.com' })] });
    await venue('Stranger', { contacts: [contact({ email: 'stranger@x.com' })] });
    await venue('No Contact');
    await account({ email: 'mail@x.com', platforms: ['ANDROID'], lastAt: daysAgo(2) });
    await account({ phone: '9876500001', platforms: ['IOS', 'WEB'], lastAt: daysAgo(60) });
    await account({ phone: '9876500002' });
    await account({ email: 'closed@x.com', platforms: ['ANDROID'], lastAt: daysAgo(1), deleted: true });
  });

  it('is a member when an open account holds one of its addresses or numbers', async () => {
    expect(await venues(yes('is_member'))).toEqual(['By Mail', 'By Phone', 'By WhatsApp']);
    expect(await venues(no('is_member'))).toEqual(['Closed', 'No Contact', 'Stranger']);
  });

  it('uses the platforms that account uses', async () => {
    expect(await venues(isIn('member_platform', 'ANDROID'))).toEqual(['By Mail']);
    expect(await venues(isIn('member_platform', 'IOS', 'ANDROID'))).toEqual(['By Mail', 'By Phone']);
    expect(await venues(notIn('member_platform', 'WEB'))).toEqual(['By Mail', 'By WhatsApp', 'Closed', 'No Contact', 'Stranger']);
  });

  it('was last active when the account was, and a lead with no account is in none of these', async () => {
    expect(await venues(rule('member_last_active', 'last_days', { value: '7' }))).toEqual(['By Mail']);
    expect(await venues(rule('member_last_active', 'not_last_days', { value: '7' }))).toEqual(['By Phone', 'By WhatsApp']);
    expect(await venues(rule('member_last_active', 'ever'))).toEqual(['By Mail', 'By Phone']);
    expect(await venues(rule('member_last_active', 'never'))).toEqual(['By WhatsApp']);
  });

  it('matches nobody, not everybody, when no account is like that', async () => {
    expect(await venues(rule('member_last_active', 'last_days', { value: '1' }))).toEqual([]);
    expect(await venues(yes('is_member'), isIn('member_platform', 'ANDROID'), rule('member_last_active', 'never'))).toEqual([]);
  });
});

describe('campaigns', () => {
  const emailed = (lead: { _id: Types.ObjectId }, over: Record<string, unknown> = {}) =>
    EmailCampaignRecipientModel.create({
      campaign_id: 'c1',
      key: new Types.ObjectId().toHexString(),
      email: `${lead._id.toHexString()}@x.com`,
      lead_type: 'VENUE_LEAD',
      lead_id: lead._id,
      status: 'SENT',
      ...over,
    });

  it('only a message that really went out was a campaign', async () => {
    const sent = await venue('Sent');
    const old = await venue('Long Ago');
    const skipped = await venue('Skipped');
    const failed = await venue('Failed');
    await venue('Never');
    await emailed(sent);
    await emailed(old, { created_at: daysAgo(60) });
    await emailed(skipped, { status: 'SKIPPED' });
    await emailed(failed, { status: 'FAILED' });

    expect(await venues(rule('campaign_email', 'ever'))).toEqual(['Long Ago', 'Sent']);
    expect(await venues(rule('campaign_email', 'never'))).toEqual(['Failed', 'Never', 'Skipped']);
    expect(await venues(rule('campaign_email', 'last_days', { value: '30' }))).toEqual(['Sent']);
    expect(await venues(rule('campaign_email', 'not_last_days', { value: '30' }))).toEqual(['Failed', 'Long Ago', 'Never', 'Skipped']);
    // Email says nothing about WhatsApp.
    expect(await venues(rule('campaign_whatsapp', 'ever'))).toEqual([]);
  });

  it('a WhatsApp campaign is its own', async () => {
    const sent = await venue('Sent');
    await venue('Never');
    await WaCampaignRecipientModel.create({ campaign_id: 'w1', lead_type: 'VENUE_LEAD', lead_id: sent._id, status: 'SENT', destination: '919876500001' });
    // A send to a member carries no lead and matches none.
    await WaCampaignRecipientModel.create({ campaign_id: 'w1', user_id: new Types.ObjectId(), status: 'SENT', destination: '919876500002' });

    expect(await venues(rule('campaign_whatsapp', 'ever'))).toEqual(['Sent']);
    expect(await venues(rule('campaign_whatsapp', 'never'))).toEqual(['Never']);
    expect(await venues(rule('campaign_email', 'ever'))).toEqual([]);
  });

  it('opened and clicked are by lead, whichever campaign it was', async () => {
    const opened = await venue('Opened');
    const clicked = await venue('Clicked');
    const ignored = await venue('Ignored');
    await emailed(opened, { opened_at: new Date() });
    await emailed(clicked, { campaign_id: 'c2', opened_at: new Date(), clicked_at: new Date() });
    await emailed(ignored);

    expect(await venues(yes('campaign_opened'))).toEqual(['Clicked', 'Opened']);
    expect(await venues(no('campaign_opened'))).toEqual(['Ignored']);
    expect(await venues(yes('campaign_clicked'))).toEqual(['Clicked']);
    expect(await venues(no('campaign_clicked'))).toEqual(['Ignored', 'Opened']);
  });
});

describe('duplicates', () => {
  it('are leads of any kind sharing a phone, an email or a website — the CRM’s own rule', async () => {
    await venue('Phone A', { contacts: [contact({ mobile_number: '+91 98765 00001' })] });
    await host('Phone B', { contacts: [contact({ mobile_number: '9876500001' })] });
    await creator('Mail A', { contacts: [contact({ email: 'same@x.com' })] });
    await community('Mail B', { contacts: [contact({ email: 'SAME@x.com' })] });
    await seller('Site A', { website: 'https://www.same.in/shop/' });
    await venue('Site B', { website: 'same.in/shop' });
    await host('Alone', { website: 'https://same.in/other', contacts: [contact({ mobile_number: '12345', email: 'alone@x.com' })] });
    await venue('Also Alone', { contacts: [contact({ mobile_number: '12345' })] });

    expect(await holds(define(ALL_TYPES, [yes('is_duplicate')]))).toEqual(['Mail A', 'Mail B', 'Phone A', 'Phone B', 'Site A', 'Site B']);
    expect(await holds(define(ALL_TYPES, [no('is_duplicate')]))).toEqual(['Alone', 'Also Alone']);
    // The pair is found even when the list draws from one of the two types only.
    expect(await holds(define(['HOST_LEAD'], [yes('is_duplicate')]))).toEqual(['Phone B']);
  });

  it('one lead repeating its own number is not two leads', async () => {
    await venue('Twice', { contacts: [contact({ mobile_number: '9876500001' }), contact({ mobile_number: '98765 00001' })] });
    expect(await venues(yes('is_duplicate'))).toEqual([]);
  });
});

describe('near', () => {
  beforeAll(() => Promise.all(Object.values(LEAD_MODELS).map((model) => model.createIndexes())));
  beforeEach(() =>
    LocationModel.create({
      location_id: 'pune-near',
      location_name: 'Pune',
      country: 'India',
      country_code: 'IN',
      state: 'Maharashtra',
      state_code: 'MH',
      city: 'Pune',
      location_image: 'https://cdn.example.com/pune.png',
      location_pincode: '411001',
      lat: 18.5204,
      lng: 73.8567,
      location_zones: [{ zone_name: 'Baner', lat: 18.559, lng: 73.7868 }],
    })
  );
  const near = (...values: string[]) => holds(define(['VENUE_LEAD', 'HOST_LEAD'], [rule('near', 'near', { values })]));

  it('is a radius around a city or one of its areas, placing leads never placed before', async () => {
    await venue('Centre', { map_link: 'https://www.google.com/maps/@18.5204,73.8567,15z' });
    await host('Baner', { city: 'Pune', area: 'Baner' });
    await venue('Mumbai', { city: 'Mumbai', map_link: 'https://www.google.com/maps/@19.0760,72.8777,15z' });
    await host('Nowhere', { city: 'Atlantis' });

    expect(await near('Pune', '', '5')).toEqual(['Centre']);
    expect(await near('Pune', '', '15')).toEqual(['Baner', 'Centre']);
    expect(await near('Pune', 'Baner', '2')).toEqual(['Baner']);
    expect(await near('pune', '', '50')).toEqual(['Baner', 'Centre']);
  });

  const aroundPune = () =>
    audienceListService.createCrm({ name: 'Around Pune', owner: 'Asha', definition: define(['VENUE_LEAD'], [rule('near', 'near', { values: ['Pune', '', '5'] })]) });

  it('a place that cannot be put on the map is refused before it is previewed or saved', async () => {
    await venue('Centre');
    await expect(near('Atlantis', '', '5')).rejects.toMatchObject({
      message: 'Group 1, filter 1: that place cannot be put on the map yet',
      extensions: { code: 'BAD_USER_INPUT' },
    });
  });

  it('a saved list whose place has gone holds nobody, rather than everybody or an error', async () => {
    await venue('Centre', { map_link: 'https://www.google.com/maps/@18.5204,73.8567,15z' });
    const { id, member_count } = await aroundPune();
    expect(member_count).toBe(1);
    await LocationModel.deleteMany({});
    expect((await audienceListService.crmMembersTable(id, true)).total).toBe(0);
    expect((await audienceListService.table(null, 'CRM')).rows.map((row) => row.member_count)).toEqual([0]);
  });

  it('a map that cannot be read holds nobody, and is reported', async () => {
    await venue('Centre', { map_link: 'https://www.google.com/maps/@18.5204,73.8567,15z' });
    const { id } = await aroundPune();
    const broken = jest.spyOn(LocationModel, 'findOne').mockImplementation(() => {
      throw new Error('Mongo is not answering');
    });
    const reported = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    try {
      expect((await audienceListService.crmMembersTable(id, true)).total).toBe(0);
      expect(reported).toHaveBeenCalledWith('crmAudience', 'areaCentre', { error: expect.any(Error), city: 'Pune' });
    } finally {
      broken.mockRestore();
      reported.mockRestore();
    }
  });
});

describe('the CRM’s own custom fields', () => {
  const field = (name: string, kind: string, over: Record<string, unknown> = {}) => CrmDynamicFieldModel.create({ name, label: name.toUpperCase(), kind, ...over });

  it('text, yes/no and choice fields are asked like any other', async () => {
    await field('gate', 'text');
    await field('open', 'boolean');
    await field('tier', 'select', { options: [{ value: 'gold', label: 'Gold' }, 'silver'], multi: true });
    await venue('A', { dynamic_values: { gate: 'North Gate', open: true, tier: ['gold', 'silver'] } });
    await venue('B', { dynamic_values: { gate: 'South gate', open: false, tier: 'silver' } });
    await venue('C');

    expect(await venues(rule('custom:gate', 'contains', { value: 'north' }))).toEqual(['A']);
    expect(await venues(rule('custom:gate', 'not_contains', { value: 'north' }))).toEqual(['B', 'C']);
    expect(await venues(rule('custom:gate', 'not_set'))).toEqual(['C']);
    expect(await venues(yes('custom:open'))).toEqual(['A']);
    expect(await venues(no('custom:open'))).toEqual(['B', 'C']);
    expect(await venues(isIn('custom:tier', 'gold'))).toEqual(['A']);
    expect(await venues(notIn('custom:tier', 'gold'))).toEqual(['B', 'C']);
  });

  it('a number is a number whether the form saved it as one or as text', async () => {
    await field('seats', 'number');
    await venue('Number', { dynamic_values: { seats: 30 } });
    await venue('Text', { dynamic_values: { seats: '120' } });
    await venue('Words', { dynamic_values: { seats: 'many' } });
    await venue('Blank', { dynamic_values: { seats: '' } });

    expect(await venues(rule('custom:seats', 'gte', { value: '30' }))).toEqual(['Number', 'Text']);
    expect(await venues(rule('custom:seats', 'lte', { value: '100' }))).toEqual(['Number']);
    expect(await venues(rule('custom:seats', 'between', { values: ['100', '200'] }))).toEqual(['Text']);
    expect(await venues(rule('custom:seats', 'set'))).toEqual(['Number', 'Text', 'Words']);
    expect(await venues(rule('custom:seats', 'not_set'))).toEqual(['Blank']);
  });

  it('only narrows the lead types it applies to, and stops existing when it is switched off', async () => {
    await field('seats', 'number', { applies_to_host: false });
    await venue('Small', { dynamic_values: { seats: 5 } });
    await venue('Big', { dynamic_values: { seats: 500 } });
    await host('Host');
    const big = rule('custom:seats', 'gte', { value: '100' });
    expect(await holds(define(['VENUE_LEAD', 'HOST_LEAD'], [big]))).toEqual(['Big', 'Host']);

    await CrmDynamicFieldModel.updateOne({ name: 'seats' }, { $set: { is_active: false } });
    await expect(holds(define(['VENUE_LEAD'], [big]))).rejects.toThrow('Group 1, filter 1: that filter no longer exists');
  });

  it('a kind the builder has no question for, or a name that is not one path segment, is not offered', async () => {
    await field('visited', 'date');
    await field('a.b', 'text');
    await expect(holds(define(['VENUE_LEAD'], [rule('custom:visited', 'set')]))).rejects.toThrow('that filter no longer exists');
    await expect(holds(define(['VENUE_LEAD'], [rule('custom:a.b', 'set')]))).rejects.toThrow('that filter no longer exists');
  });
});

describe('stored fields', () => {
  it('lists, ids, numbers and “nothing set” are read off the lead', async () => {
    const pets = new Types.ObjectId();
    const sports = new Types.ObjectId();
    await venue('Pets', { super_category_id: pets, category_ids: [sports], tags: ['vip', 'pune'], capacity_min: 20, assigned_user_id: 'staff-1' });
    await venue('Plain', { tags: [], capacity_min: null });

    expect(await venues(isIn('super_category', pets.toHexString()))).toEqual(['Pets']);
    expect(await venues(isIn('super_category', NONE_OPTION))).toEqual(['Plain']);
    expect(await venues(isIn('category', sports.toHexString()))).toEqual(['Pets']);
    expect(await venues(isIn('tags', 'vip'))).toEqual(['Pets']);
    expect(await venues(notIn('tags', 'vip'))).toEqual(['Plain']);
    expect(await venues(rule('capacity_min', 'set'))).toEqual(['Pets']);
    expect(await venues(rule('capacity_min', 'lte', { value: '19' }))).toEqual([]);
    expect(await venues(isIn('assigned_to', 'staff-1'))).toEqual(['Pets']);
    expect(await venues(isIn('assigned_to', NONE_OPTION))).toEqual(['Plain']);
  });

  it('a yes/no field never answered is a no', async () => {
    const legacy = await host('Legacy');
    await host('Needs', { need_venue: true });
    await LEAD_MODELS.HOST_LEAD.collection.updateOne({ _id: legacy._id }, { $unset: { need_venue: '' } });
    expect(await holds(define(['HOST_LEAD'], [yes('need_venue')]))).toEqual(['Needs']);
    expect(await holds(define(['HOST_LEAD'], [no('need_venue')]))).toEqual(['Legacy']);
  });

  it('a filter that looks like a pattern is only text', async () => {
    await venue('Dots', { area: 'Sector 5.1 (East)' });
    await venue('Other', { area: 'Sector 5X1 East' });
    expect(await venues(rule('area', 'contains', { value: '5.1 (' }))).toEqual(['Dots']);
  });
});
