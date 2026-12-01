jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { UserModel } from '@modules/access/user/user.model';
import { VenueLeadModel } from '@modules/crm/crm/crm.model';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { subscriber } from '../../../campaigns/__tests__/helpers';
import { contact, creator, host as hostLead, venue as venueLead, waLead } from '../../../crmAudience/__tests__/fixtures';
import { peopleOf } from '../../../campaigns/campaignPeople';
import { findContacts } from '../../contactMap.service';
import { account, accountList, campaignPeople, chat, foundFor, host, instagramLead, leadList, marketingLead, venue } from '../fixtures';

/**
 * Finding what a person is missing in the other records Duncit has of them, over
 * every place it looks — and everybody it must not look up, or must not trust.
 */

const PHONE = '9876543210';
const FULL = `91${PHONE}`;

describe('from a number', () => {
  it('finds the email, the Instagram and the account of the open account that holds it', async () => {
    await waLead(FULL);
    const id = await account({ phone: PHONE, email: 'asha@x.com', instagram: 'Asha.Rao', name: 'Asha' });
    const found = await foundFor(await leadList('WA_USER_LEAD'));
    const from = { via: 'NUMBER', source: 'USER', source_id: String(id), source_name: 'Asha' };
    expect(found).toEqual({
      EMAIL: { found: 'EMAIL', value: 'asha@x.com', ...from },
      INSTAGRAM: { found: 'INSTAGRAM', value: 'asha.rao', ...from },
      ACCOUNT: { found: 'ACCOUNT', value: String(id), ...from },
    });
  });

  it.each([PHONE, `+91 98765 43210`, `0${PHONE}`, `91-98765-43210`])('knows it however the CRM typed it: %s', async (typed) => {
    await waLead(FULL);
    const lead = await venueLead('Clay Studio', { contacts: [contact({ mobile_number: typed, email: 'clay@x.com' })], instagram_link: '@claystudio' });
    const found = await foundFor(await leadList('WA_USER_LEAD'));
    expect(found.EMAIL).toEqual({ found: 'EMAIL', value: 'clay@x.com', via: 'NUMBER', source: 'VENUE_LEAD', source_id: String(lead._id), source_name: 'Clay Studio' });
    expect(found.INSTAGRAM?.value).toBe('claystudio');
    expect(found.ACCOUNT).toBeUndefined();
  });

  it('is not the same number in another country', async () => {
    await waLead(`1${PHONE}`);
    await venueLead('Clay Studio', { contacts: [contact({ mobile_number: PHONE, email: 'clay@x.com' })] });
    expect(await foundFor(await leadList('WA_USER_LEAD'))).toEqual({});
  });

  it('takes the address of the contact who answers it, or the business one, and never a colleague’s', async () => {
    await waLead(FULL);
    await venueLead('Clay Studio', {
      contacts: [contact({ name: 'Asha', mobile_number: PHONE }), contact({ name: 'Ravi', email: 'ravi@x.com' })],
    });
    expect((await foundFor(await leadList('WA_USER_LEAD'))).EMAIL).toBeUndefined();
    await venueLead('Clay Cafe', {
      contacts: [contact({ name: 'Asha', mobile_number: PHONE }), contact({ name: 'Ravi', email: 'ravi@x.com' }), contact({ name: '', email: 'hello@clay.com' })],
    });
    expect((await foundFor(await leadList('WA_USER_LEAD'))).EMAIL).toMatchObject({ value: 'hello@clay.com', source_name: 'Clay Cafe' });
  });

  it('trusts an account before a lead, and a lead before an Instagram lead', async () => {
    await waLead(FULL);
    await instagramLead('asha.ig', { phones: [PHONE], emails: ['ig@x.com'] });
    expect((await foundFor(await leadList('WA_USER_LEAD'))).EMAIL).toMatchObject({ value: 'ig@x.com', source: 'INSTAGRAM_LEAD', source_name: 'asha.ig' });
    await hostLead('Host Lead', { contacts: [contact({ whatsapp_number: PHONE, email: 'host@x.com' })] });
    expect((await foundFor(await leadList('WA_USER_LEAD'))).EMAIL).toMatchObject({ value: 'host@x.com', source: 'HOST_LEAD' });
    await account({ phone: PHONE, email: 'own@x.com' });
    expect((await foundFor(await leadList('WA_USER_LEAD'))).EMAIL).toMatchObject({ value: 'own@x.com', source: 'USER' });
  });

  it('that leads to more than three different addresses is a shared desk, and adds none', async () => {
    await waLead(FULL);
    const listed = async (email: string) => venueLead(email, { contacts: [contact({ mobile_number: PHONE, email })] });
    for (const email of ['a@x.com', 'b@x.com', 'c@x.com']) await listed(email);
    const list = await leadList('WA_USER_LEAD');
    expect((await foundFor(list)).EMAIL?.value).toBe('a@x.com');
    await listed('d@x.com');
    expect((await foundFor(list)).EMAIL).toBeUndefined();
  });
});

describe('from an email address', () => {
  it('finds the number to write to on WhatsApp: the account’s WhatsApp one, not the one it signs in with', async () => {
    await venueLead('Clay Studio', { contacts: [contact({ email: 'Asha@X.com' })] });
    await account({ email: 'asha@x.com', phone: PHONE, whatsapp: '9000000001' });
    expect((await foundFor(await leadList('VENUE_LEAD'))).NUMBER).toMatchObject({ value: '919000000001', via: 'EMAIL', source: 'USER' });
  });

  it('finds it on a Marketing lead, a host and a venue owner', async () => {
    const list = await leadList('VENUE_LEAD');
    await venueLead('Clay Studio', { contacts: [contact({ email: 'asha@x.com' })] });
    await venue({ owner_email: 'asha@x.com', owner_phone: '9000000003' });
    expect((await foundFor(list)).NUMBER).toMatchObject({ value: '919000000003', source: 'VENUE', source_name: 'Venue Vista' });
    await host({ email: 'asha@x.com', phone: '9000000002' });
    expect((await foundFor(list)).NUMBER).toMatchObject({ value: '919000000002', source: 'HOST', source_name: 'Host Hari' });
    await marketingLead({ emails: ['asha@x.com'], phones: ['9000000001'] });
    expect((await foundFor(list)).NUMBER).toMatchObject({ value: '919000000001', source: 'MARKETING_LEAD', source_name: 'Marketing Mia' });
  });

  it('leaves a number WhatsApp cannot reach', async () => {
    await venueLead('Clay Studio', { contacts: [contact({ email: 'asha@x.com' })] });
    await marketingLead({ emails: ['asha@x.com'], phones: ['0522 4001234', 'ask reception'] });
    expect(await foundFor(await leadList('VENUE_LEAD'))).toEqual({});
  });
});

describe('from an Instagram', () => {
  it('finds the address and number the person wrote in a chat', async () => {
    const lead = await creator('Asha Creates', { contacts: [], primary_platform: 'Instagram', handle: '@Asha.Creates' });
    const talk = await chat('asha.creates', { participant: { external_id: 'x', username: 'Asha.Creates', name: 'Asha' }, contact_emails: ['asha@x.com'], contact_phones: [PHONE] });
    const found = await foundFor(await leadList('CREATOR_LEAD'), lead.creator_name);
    const from = { via: 'INSTAGRAM', source: 'INSTAGRAM_CHAT', source_id: String(talk._id), source_name: 'Asha' };
    expect(found).toEqual({ EMAIL: { found: 'EMAIL', value: 'asha@x.com', ...from }, NUMBER: { found: 'NUMBER', value: FULL, ...from } });
  });

  it('finds them on the Instagram lead of that name, and goes one step on from there', async () => {
    await creator('Asha Creates', { profile_links: ['https://www.instagram.com/asha.creates/?hl=en'] });
    await instagramLead('asha.creates', { name: 'Asha K', emails: ['asha@x.com'] });
    await account({ email: 'asha@x.com', phone: PHONE });
    const found = await foundFor(await leadList('CREATOR_LEAD'));
    expect(found.EMAIL).toMatchObject({ value: 'asha@x.com', source: 'INSTAGRAM_LEAD', source_name: 'Asha K' });
    expect(found.NUMBER).toMatchObject({ value: FULL, via: 'EMAIL', source: 'USER' });
  });

  it('of an account is read off its profile, to look it up by', async () => {
    await account({ email: 'asha@x.com', instagram: 'asha.rao' });
    await marketingLead({ instagram_handle: 'asha.rao', phones: [PHONE] });
    expect((await foundFor(await accountList())).NUMBER).toMatchObject({ value: FULL, via: 'INSTAGRAM', source: 'MARKETING_LEAD' });
  });

  it('is not a link to a post or a reel', async () => {
    await creator('Asha Creates', { instagram_link: 'https://instagram.com/reel/abc' });
    await creator('Ravi Creates', { instagram_link: 'https://instagram.com/reel/xyz', contacts: [contact({ email: 'ravi@x.com', mobile_number: PHONE })] });
    expect(await foundFor(await leadList('CREATOR_LEAD'), 'Asha Creates')).toEqual({});
  });
});

describe('nothing is added', () => {
  it('to somebody who lacks nothing, or by their own record', async () => {
    await account({ email: 'asha@x.com', phone: PHONE, instagram: 'asha.rao' });
    await venueLead('Clay Studio', { contacts: [contact({ email: 'asha@x.com', mobile_number: '9000000001' })], instagram_link: 'clay' });
    expect(await foundFor(await accountList())).toEqual({});
    expect(await foundFor(await leadList('VENUE_LEAD'))).toEqual({ ACCOUNT: expect.objectContaining({ via: 'EMAIL' }) });
  });

  it('from a closed or suspended account, a half-filled partner form or a chat that asked us to stop', async () => {
    await waLead(FULL);
    await waLead('919000000005');
    await account({ phone: '9000000005', email: 'closed@x.com', deleted: true });
    await account({ phone: PHONE, email: 'suspended@x.com', status: 'SUSPENDED' });
    await host({ phone: PHONE, email: 'draft@x.com', status: 'DRAFT' });
    await venue({ owner_phone: PHONE, owner_email: 'rejected@x.com', status: 'REJECTED' });
    await chat('stop', { contact_phones: [PHONE], contact_emails: ['stop@x.com'], opted_out: true });
    await chat('fb', { platform: 'FACEBOOK', contact_phones: [PHONE], contact_emails: ['fb@x.com'] });
    expect(await foundFor(await leadList('WA_USER_LEAD'))).toEqual({});
  });

  it('to whoever is flagged do not campaign or asked to stop, on their own record or by their number', async () => {
    await marketingLead({ phones: [PHONE], emails: ['asha@x.com'] });
    await waLead(FULL, { do_not_campaign: true });
    const list = await leadList('WA_USER_LEAD');
    expect(await foundFor(list)).toEqual({});
    await WaUserLeadModel.updateOne({ phone: FULL }, { $set: { do_not_campaign: false, opted_out_at: new Date() } });
    expect(await foundFor(list)).toEqual({});
    // The same number on a lead of another kind.
    await venueLead('Clay Studio', { contacts: [contact({ mobile_number: PHONE })] });
    expect(await foundFor(await leadList('VENUE_LEAD'))).toEqual({});
    await WaUserLeadModel.updateOne({ phone: FULL }, { $set: { opted_out_at: null } });
    expect((await foundFor(list)).EMAIL?.value).toBe('asha@x.com');
  });

  it('to a suspended account, and nothing is read when there is nobody to look up', async () => {
    await account({ email: 'asha@x.com', status: 'SUSPENDED' });
    await marketingLead({ phones: [PHONE], emails: ['asha@x.com'] });
    expect(await foundFor(await accountList())).toEqual({});
    expect((await findContacts([])).size).toBe(0);
  });
});

describe('records as older versions stored them', () => {
  it('are read without what they never had', async () => {
    await VenueLeadModel.collection.insertOne({ city: 'Pune' } as never);
    await VenueLeadModel.collection.insertOne({ city: 'Pune', contacts: [{}, { name: null, email: null, mobile_number: null, whatsapp_number: FULL }, { email: 'clay@x.com' }] } as never);
    await waLead(FULL);
    await host({ phone: '9000000001', email: 'hari@x.com', full_name: null });
    await waLead('919000000001');
    const list = await leadList('WA_USER_LEAD');
    const people = await campaignPeople(list);
    expect(people.map(({ emails }) => emails[0]).sort((a, b) => a.address.localeCompare(b.address))).toEqual([
      expect.objectContaining({ address: 'clay@x.com', found: expect.objectContaining({ source: 'VENUE_LEAD', source_name: '' }) }),
      expect.objectContaining({ address: 'hari@x.com', found: expect.objectContaining({ source: 'HOST', source_name: '' }) }),
    ]);
  });

  it('are accounts with no profile too', async () => {
    const id = await account({ email: 'asha@x.com', phone: PHONE });
    await UserModel.collection.updateOne({ _id: id }, { $unset: { profile: '' } });
    await waLead(FULL);
    expect((await foundFor(await leadList('WA_USER_LEAD'))).EMAIL).toMatchObject({ value: 'asha@x.com', source_name: '' });
  });

  it('are Instagram and Marketing leads without a handle or an address', async () => {
    await marketingLead({ phones: [PHONE], instagram_handle: 'not a handle!' });
    await chat('', { contact_phones: [PHONE] });
    await waLead(FULL);
    expect(await foundFor(await leadList('WA_USER_LEAD'))).toEqual({});
  });
});

describe('the people of a campaign', () => {
  it('who have no name go by the record’s', async () => {
    await subscriber('mia@x.com');
    await marketingLead({ emails: ['mia@x.com'], phones: [PHONE] });
    const [person] = await peopleOf({ kind: 'SUBSCRIBERS' });
    expect(person).toMatchObject({ type: 'SUBSCRIBER', whatsapp: FULL, whatsapp_name: 'Marketing Mia', name: '' });
  });

  it('have what was found, under whose name it was, and how it was found', async () => {
    await waLead(FULL, { name: '' });
    await account({ phone: PHONE, email: 'asha@x.com', name: 'Asha' });
    const [person] = await campaignPeople(await leadList('WA_USER_LEAD'));
    expect(person).toMatchObject({
      type: 'WA_USER_LEAD',
      whatsapp: FULL,
      emails: [{ address: 'asha@x.com', name: 'Asha', found: { found: 'EMAIL', via: 'NUMBER', source: 'USER' } }],
    });
    expect(person.whatsapp_found).toBeUndefined();
  });

  it('keep their own name and their own contacts', async () => {
    await venueLead('Clay Studio', { contacts: [contact({ name: 'Asha Rao', email: 'own@x.com' })] });
    await account({ email: 'own@x.com', phone: PHONE, name: 'Somebody' });
    await hostLead('Lacks Nothing', { contacts: [contact({ email: 'full@x.com', mobile_number: '9000000001' })] });
    const people = await campaignPeople(await leadList('VENUE_LEAD', 'HOST_LEAD'));
    expect(people.find((person) => person.type === 'VENUE_LEAD')).toMatchObject({
      name: 'Clay Studio',
      emails: [{ address: 'own@x.com', name: 'Asha Rao' }],
      whatsapp: FULL,
      whatsapp_name: 'Clay Studio',
      has_number: true,
      whatsapp_found: { found: 'NUMBER', via: 'EMAIL', source: 'USER' },
    });
    const full = people.find((person) => person.type === 'HOST_LEAD');
    expect(full?.emails[0].found).toBeUndefined();
    expect(full?.whatsapp_found).toBeUndefined();
  });

  it('typed in by number are found too', async () => {
    await account({ phone: PHONE, email: 'asha@x.com' });
    const [person] = await peopleOf({ kind: 'NUMBERS', numbers: [{ name: 'Asha', extension: '91', number: PHONE }] });
    expect(person.emails).toEqual([expect.objectContaining({ address: 'asha@x.com', name: 'Asha' })]);
  });
});
