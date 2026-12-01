jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => (key === 'MWEB_BASE_URL' ? 'https://m.duncit.test/' : '')),
}));

import mongoose from 'mongoose';
import { MailPreferenceModel } from '@modules/content/mailPreference/mailPreference.model';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { audienceListService } from '../../../audienceList.service';
import { audiencePeople } from '../../../campaigns/campaignAudiencePeople';
import { checkAudience } from '../../../campaigns/campaignCheck';
import { exclusionOf, type CampaignPerson } from '../../../campaigns/campaignPeople';
import { recipientsTable } from '../../../campaigns/campaignService';
import { forgetCampaignSettings } from '../../../campaigns/campaignSettings.service';
import { launchEmailCampaign, saveEmailCampaign } from '../../../campaigns/email/email.service';
import { whatsappPlan } from '../../../campaigns/reach/whatsapp.reach';
import { MJML, emailRows, mailServer, runEmail } from '../../../campaigns/__tests__/helpers';
import { contact, venue as venueLead, waLead } from '../../../crmAudience/__tests__/fixtures';
import { foundOnRow } from '../../contactMap.people';
import { account, campaignPeople, instagramLead, leadList, marketingLead } from '../fixtures';

/** A campaign to people who lack the contact its channel needs: what was said of it, who got it, and what their row says. */

const PHONE = '9876543210';
const FULL = `91${PHONE}`;

let mail: ReturnType<typeof mailServer>;
beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  forgetCampaignSettings();
  mail = mailServer();
});
afterEach(() => mail.restore());

const toList = (list_id: string, exclude_list_ids: string[] = []) => ({ kind: 'LIST' as const, list_id, exclude_list_ids });

async function sendEmail(listId: string, exclude: string[] = []) {
  const { campaign_id } = await saveEmailCampaign({ name: 'October drop', audience: toList(listId, exclude), subject: 'News', body: MJML }, null);
  await launchEmailCampaign(campaign_id, null);
  return runEmail(campaign_id);
}

const emailCheck = (listId: string, exclude: string[] = []) => checkAudience({ channel: 'EMAIL', audience: toList(listId, exclude) });
const outcomes = async (campaignId: string) => (await emailRows(campaignId)).map(({ email, status, reason_code }) => [email, status, reason_code]);

describe('an email campaign to people who only have a number', () => {
  it('goes to the address the mapping found, exactly as the check said', async () => {
    const asha = await waLead(FULL, { name: 'Asha' });
    await waLead('919000000009', { name: 'Nobody Knows' });
    await account({ phone: PHONE, email: 'asha@x.com', name: 'Asha Rao' });
    const list = await leadList('WA_USER_LEAD');

    expect(await emailCheck(list)).toMatchObject({ total: 2, reachable: 1, skips: [{ reason: 'NO_EMAIL', count: 1 }], found: [{ source: 'USER', count: 1 }] });

    const done = await sendEmail(list);
    expect(mail.to()).toEqual(['asha@x.com']);
    expect(await outcomes(done.campaign_id)).toEqual([
      ['', 'SKIPPED', 'NO_EMAIL'],
      ['asha@x.com', 'SENT', ''],
    ]);
    const row = (await emailRows(done.campaign_id))[1];
    // Still the WhatsApp lead it was sent to, with how its address was found.
    expect(row).toMatchObject({ lead_type: 'WA_USER_LEAD', lead_id: asha._id, name: 'Asha', found_via: 'NUMBER', found_source: 'USER' });
    expect(row.found_id).not.toBe('');
  });

  it('writes once to an address several people lead to, and not to one that opted out', async () => {
    await waLead(FULL, { name: 'Asha' });
    await venueLead('Clay Studio', { contacts: [contact({ mobile_number: PHONE })] });
    await account({ phone: PHONE, email: 'asha@x.com' });
    const list = await leadList('WA_USER_LEAD', 'VENUE_LEAD');
    expect(await emailCheck(list)).toMatchObject({ reachable: 1, skips: [{ reason: 'DUPLICATE', count: 1 }] });
    await MailPreferenceModel.create({ email: 'asha@x.com', opted_out: ['marketing'] });
    expect(await emailCheck(list)).toMatchObject({ reachable: 0, found: [], skips: [{ reason: 'DUPLICATE', count: 1 }, { reason: 'OPTED_OUT', count: 1 }] });
  });

  it('does not go to somebody the CRM flagged, whose address is somewhere else', async () => {
    await waLead(FULL, { name: 'Asha', do_not_campaign: true });
    await account({ phone: PHONE, email: 'asha@x.com' });
    expect(await emailCheck(await leadList('WA_USER_LEAD'))).toMatchObject({ reachable: 0, skips: [{ reason: 'NO_EMAIL', count: 1 }] });
  });

  it('leaves out whoever is in a list it leaves out, as whichever record of theirs', async () => {
    await waLead(FULL, { name: 'Asha' });
    await venueLead('Clay Studio', { contacts: [contact({ email: 'asha@x.com' })] });
    await account({ phone: PHONE, email: 'asha@x.com' });
    const numbers = await leadList('WA_USER_LEAD');
    const venues = await leadList('VENUE_LEAD');
    expect(await emailCheck(numbers, [venues])).toMatchObject({ reachable: 0, skips: [{ reason: 'EXCLUDED', count: 1 }] });
    expect(await emailCheck(venues, [numbers])).toMatchObject({ reachable: 0, skips: [{ reason: 'EXCLUDED', count: 1 }] });
  });

  it('hides an address found on a CRM lead from a seat that may not read the CRM, whoever it is for', async () => {
    await account({ phone: PHONE, name: 'Asha' });
    await venueLead('Clay Studio', { contacts: [contact({ mobile_number: PHONE, email: 'clay@x.com' })] });
    const list = await audienceListService.create({ name: 'Everyone', owner: 'Asha', filters: [] });
    // Before it is sent, person by person, and after.
    const before = async (hide: boolean) => (await audiencePeople({ channel: 'EMAIL', audience: toList(list.id) }, 'REACHED', null, hide)).rows.map(({ address }) => address);
    expect(await before(true)).toEqual(['c***@x.com']);
    expect(await before(false)).toEqual(['clay@x.com']);
    const { campaign_id } = await sendEmail(list.id);
    const shown = async (hide: boolean) => (await recipientsTable('EMAIL', campaign_id, 'ALL', null, hide)).rows[0];
    expect(await shown(true)).toMatchObject({ person_type: 'USER', address: 'c***@x.com', found_via: 'NUMBER', found_source: 'VENUE_LEAD' });
    expect(await shown(false)).toMatchObject({ address: 'clay@x.com' });
  });

  it('shows an account’s own address to everybody, as before', async () => {
    await account({ email: 'asha@x.com', name: 'Asha' });
    const list = await audienceListService.create({ name: 'Everyone', owner: 'Asha', filters: [] });
    const { campaign_id } = await sendEmail(list.id);
    expect((await recipientsTable('EMAIL', campaign_id, 'ALL', null, true)).rows[0]).toMatchObject({ address: 'asha@x.com', found_via: null, found_source: null });
  });
});

describe('a WhatsApp campaign to people who only have an email address', () => {
  const plan = (people: readonly CampaignPerson[]) => whatsappPlan(people, { isExcluded: () => false, cap: 0 });

  it('goes to the number the mapping found', async () => {
    await venueLead('Clay Studio', { contacts: [contact({ email: 'asha@x.com' })] });
    await marketingLead({ emails: ['asha@x.com'], phones: [PHONE] });
    const list = await leadList('VENUE_LEAD');
    expect(await checkAudience({ channel: 'WHATSAPP', audience: toList(list) })).toMatchObject({ reachable: 1, found: [{ source: 'MARKETING_LEAD', count: 1 }] });
    const { send } = await plan(await campaignPeople(list));
    expect(send.map(({ address }) => address)).toEqual([FULL]);
    expect(foundOnRow(send[0])).toEqual({ found_via: 'EMAIL', found_source: 'MARKETING_LEAD', found_id: expect.any(String) });
  });

  it('still leaves out a number whose owner asked us to stop', async () => {
    await venueLead('Clay Studio', { contacts: [contact({ email: 'asha@x.com' })] });
    await marketingLead({ emails: ['asha@x.com'], phones: [PHONE] });
    await WaUserLeadModel.create({ phone: FULL, opted_out_at: new Date() });
    const { send, skip } = await plan(await campaignPeople(await leadList('VENUE_LEAD')));
    expect(send).toEqual([]);
    expect(skip.map(({ reason }) => reason)).toEqual(['DO_NOT_CAMPAIGN']);
  });

  it('counts sources most first, and says nothing of somebody on their own contact', async () => {
    const [first, second, third] = ['9000000001', '9000000002', '9000000003'];
    await venueLead('One', { contacts: [contact({ email: 'one@x.com' })] });
    await venueLead('Two', { contacts: [contact({ email: 'two@x.com' })] });
    await venueLead('Three', { contacts: [contact({ email: 'three@x.com' })] });
    await venueLead('Own', { contacts: [contact({ email: 'own@x.com', mobile_number: PHONE })] });
    await marketingLead({ emails: ['one@x.com'], phones: [first] });
    await marketingLead({ emails: ['two@x.com'], phones: [second] });
    await account({ email: 'three@x.com', phone: third });
    await venueLead('Four', { contacts: [contact({ email: 'four@x.com' })] });
    await instagramLead('four', { emails: ['four@x.com'], phones: ['9000000004'] });
    const { found } = await checkAudience({ channel: 'WHATSAPP', audience: toList(await leadList('VENUE_LEAD')) });
    expect(found).toEqual([
      { source: 'MARKETING_LEAD', count: 2 },
      { source: 'INSTAGRAM_LEAD', count: 1 },
      { source: 'USER', count: 1 },
    ]);
  });
});

describe('an app campaign', () => {
  it('reaches the account of a lead that leads to it only through another record', async () => {
    // The lead's number is on a Marketing lead, whose address is the account's.
    await waLead(FULL, { name: 'Asha' });
    await marketingLead({ emails: ['asha@x.com'], phones: [PHONE] });
    await account({ email: 'asha@x.com' });
    const check = await checkAudience({ channel: 'NOTIFICATION', audience: toList(await leadList('WA_USER_LEAD')) });
    expect(check).toMatchObject({ accounts: 1, no_account: 0, found: [] });
  });
});

it('a list that leaves nobody out leaves nobody out', async () => {
  await waLead(FULL);
  const [person] = await campaignPeople(await leadList('WA_USER_LEAD'));
  expect((await exclusionOf([await leadList('VENUE_LEAD')]))(person)).toBe(false);
});
