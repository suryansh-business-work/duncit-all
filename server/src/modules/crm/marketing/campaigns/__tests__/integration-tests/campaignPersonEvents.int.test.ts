jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { GraphQLError } from 'graphql';
import mongoose, { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { community, contact, creator, host, seller, venue, waLead } from '../../../crmAudience/__tests__/fixtures';
import type { AudienceLeadType } from '../../../crmAudience/crmAudience.types';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { campaignResolvers } from '../../campaign.resolver';
import { CampaignEventModel } from '../../campaignEvent.model';
import type { CampaignPersonType } from '../../campaign.types';
import { member } from '../helpers';

/**
 * What one person did with one campaign, asked for from their own page: an
 * account's in the Admin console, a lead's in the CRM. The row asked about has
 * to be that person's, whoever may open the page.
 */

// The first write of each model waits for its indexes; here, not inside the first test's five seconds.
beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);

const { Query } = campaignResolvers;
const as =(...roles: string[]) => makeContext({ roles });
const admin = as('SUPER_ADMIN');

let seq = 0;
/** One email campaign's row for a person. */
async function rowOf(person_type: CampaignPersonType, person_id: Types.ObjectId | null, email = '') {
  seq += 1;
  const doc = await EmailCampaignRecipientModel.create({
    campaign_id: `c${seq}`,
    key: new Types.ObjectId().toHexString(),
    slot: `slot-${seq}`,
    email,
    person_type,
    person_id,
    status: 'SENT',
    sent_at: new Date('2026-11-20T10:00:00.000Z'),
  });
  return String(doc._id);
}

const eventOf = (recipient_id: string, kind: 'OPENED' | 'CLICKED', at: string, over: Record<string, unknown> = {}) =>
  CampaignEventModel.create({ channel: 'EMAIL', campaign_id: 'c', recipient_id: new Types.ObjectId(recipient_id), kind, source: kind === 'OPENED' ? 'PIXEL' : 'LINK', at: new Date(at), ...over });

const ofUser = (user_id: string, recipient_id: string, ctx: GraphQLContext = admin) => Query.userCampaignEvents(null, { user_id, recipient_id }, ctx);
const ofLead = (lead_type: AudienceLeadType, lead_id: string, recipient_id: string, ctx: GraphQLContext = as('CRM_MANAGER')) =>
  Query.leadCampaignEvents(null, { lead_type, lead_id, recipient_id }, ctx);

const codeOf = async (call: Promise<unknown>): Promise<string> =>
  call.then(
    () => 'ALLOWED',
    (error: unknown) => (error instanceof GraphQLError ? String(error.extensions.code) : `threw ${String(error)}`)
  );

describe('an account’s events', () => {
  it('are everything it did with the campaign, oldest first, and nothing a mail server did', async () => {
    const user = await member();
    const row = await rowOf('USER', user._id);
    await eventOf(row, 'CLICKED', '2026-11-20T12:00:00.000Z', { link_index: 2, url: 'https://duncit.com/pods', device_type: 'MOBILE', os: 'Android', browser: 'Chrome', country: 'IN', region: 'MH', city: 'Pune' });
    await eventOf(row, 'OPENED', '2026-11-20T11:00:00.000Z');
    await eventOf(row, 'OPENED', '2026-11-20T10:00:01.000Z', { machine: true });
    await eventOf(await rowOf('USER', (await member())._id), 'OPENED', '2026-11-20T11:30:00.000Z');

    const events = await ofUser(user.id, row);
    expect(events.map((event) => [event.kind, event.source, event.at])).toEqual([
      ['OPENED', 'PIXEL', '2026-11-20T11:00:00.000Z'],
      ['CLICKED', 'LINK', '2026-11-20T12:00:00.000Z'],
    ]);
    expect(events[1]).toMatchObject({ recipient_id: row, link_index: 2, url: 'https://duncit.com/pods', device_type: 'MOBILE', os: 'Android', browser: 'Chrome', country: 'IN', region: 'MH', city: 'Pune' });
  });

  it('are none when it did nothing', async () => {
    const user = await member();
    expect(await ofUser(user.id, await rowOf('USER', user._id))).toEqual([]);
  });

  it('include a campaign it was reached by on its address, before it had an account', async () => {
    const user = await member({ email: 'asha@example.com' });
    const row = await rowOf('SUBSCRIBER', new Types.ObjectId(), 'asha@example.com');
    await eventOf(row, 'OPENED', '2026-11-20T11:00:00.000Z');
    expect(await ofUser(user.id, row)).toHaveLength(1);
  });

  it('are refused for a campaign of somebody else, one that does not exist and one that cannot', async () => {
    const user = await member({ email: 'asha@example.com' });
    const theirs = await rowOf('USER', (await member())._id, 'ravi@example.com');
    await eventOf(theirs, 'OPENED', '2026-11-20T11:00:00.000Z');
    for (const id of [theirs, new Types.ObjectId().toHexString(), 'not-an-id', '']) {
      await expect(ofUser(user.id, id)).rejects.toMatchObject({ message: 'That campaign is not one of theirs', extensions: { code: 'NOT_FOUND' } });
    }
    expect(await codeOf(ofUser(new Types.ObjectId().toHexString(), theirs))).toBe('NOT_FOUND');
    expect(await codeOf(ofUser('not-an-id', theirs))).toBe('NOT_FOUND');
  });

  it('are for whoever may open the account’s page, and nobody else', async () => {
    const user = await member({ city: 'Pune' });
    await UserModel.updateOne({ _id: user._id }, { $set: { 'profile.zone': 'West' } });
    const row = await rowOf('USER', user._id);
    const verdict = (ctx: GraphQLContext) => codeOf(ofUser(user.id, row, ctx));

    for (const role of ['SUPER_ADMIN', 'SUPPORT_USER', 'MARKETING_MANAGER']) expect([role, await verdict(as(role))]).toEqual([role, 'ALLOWED']);
    for (const role of ['CRM_MANAGER', 'COMMUNICATIONS_MANAGER', 'MARKETING_EDITOR', 'FINANCE_USER', 'FINANCE_MANAGER', 'HOST', 'USER']) {
      expect([role, await verdict(as(role))]).toEqual([role, 'FORBIDDEN']);
    }
    expect(await verdict(makeContext())).toBe('UNAUTHENTICATED');
    // Held to the city or the zones they run.
    expect(await verdict(makeContext({ roles: ['CITY_ADMIN'], assigned_city: 'Pune' }))).toBe('ALLOWED');
    expect(await verdict(makeContext({ roles: ['CITY_ADMIN'], assigned_city: 'Delhi' }))).toBe('FORBIDDEN');
    expect(await verdict(makeContext({ roles: ['ZONAL_ADMIN'], assigned_zones: ['West'] }))).toBe('ALLOWED');
    expect(await verdict(makeContext({ roles: ['ZONAL_ADMIN'], assigned_zones: ['East'] }))).toBe('FORBIDDEN');
  });
});

describe('a lead’s events', () => {
  const leads: [AudienceLeadType, () => Promise<{ _id: Types.ObjectId }>][] = [
    ['VENUE_LEAD', () => venue('Grand Hall')],
    ['HOST_LEAD', () => host('Run Club')],
    ['ECOMM_LEAD', () => seller('Kraft Co')],
    ['CREATOR_LEAD', () => creator('Riya Runs')],
    ['COMMUNITY_LEAD', () => community('Trail Runners')],
    ['WA_USER_LEAD', () => waLead('919876543210')],
  ];

  it.each(leads)('are its own, for a %s', async (type, create) => {
    const lead = await create();
    const row = await rowOf(type, lead._id);
    await eventOf(row, 'CLICKED', '2026-11-20T12:00:00.000Z', { url: 'https://duncit.com/partners' });
    expect((await ofLead(type, String(lead._id), row)).map((event) => event.url)).toEqual(['https://duncit.com/partners']);
  });

  it('include a campaign it was reached by on its contact’s address', async () => {
    const lead = await host('Run Club', { contacts: [contact({ email: 'run@example.com' })] });
    const row = await rowOf('CONTACT', null, 'run@example.com');
    await eventOf(row, 'OPENED', '2026-11-20T11:00:00.000Z');
    expect(await ofLead('HOST_LEAD', String(lead._id), row)).toHaveLength(1);
  });

  it('are refused for a campaign of another lead, of the same id under another type, and of no lead at all', async () => {
    const lead = await venue('Grand Hall');
    const other = await rowOf('VENUE_LEAD', (await venue('Other Hall'))._id);
    const row = await rowOf('VENUE_LEAD', lead._id);
    expect(await codeOf(ofLead('VENUE_LEAD', String(lead._id), other))).toBe('NOT_FOUND');
    expect(await codeOf(ofLead('HOST_LEAD', String(lead._id), row))).toBe('NOT_FOUND');
    expect(await codeOf(ofLead('VENUE_LEAD', new Types.ObjectId().toHexString(), row))).toBe('NOT_FOUND');
    expect(await codeOf(ofLead('VENUE_LEAD', 'not-an-id', row))).toBe('NOT_FOUND');
  });

  it('are for the CRM’s own seats, and nobody else', async () => {
    const lead = await venue('Grand Hall');
    const row = await rowOf('VENUE_LEAD', lead._id);
    const verdict = (ctx: GraphQLContext) => codeOf(ofLead('VENUE_LEAD', String(lead._id), row, ctx));
    for (const role of ['SUPER_ADMIN', 'CRM_MANAGER']) expect([role, await verdict(as(role))]).toEqual([role, 'ALLOWED']);
    for (const role of ['MARKETING_MANAGER', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER', 'COMMUNICATIONS_MANAGER', 'USER']) {
      expect([role, await verdict(as(role))]).toEqual([role, 'FORBIDDEN']);
    }
    expect(await verdict(makeContext())).toBe('UNAUTHENTICATED');
  });
});
