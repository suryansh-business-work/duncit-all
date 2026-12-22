import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { ApolloServer } from '@apollo/server';
import { Types } from 'mongoose';
import type { AuthUser, GraphQLContext } from '@context';
import { resolvers, typeDefs } from '@modules';
import { UserRoleModel } from '@modules/access/user/relations';
import { VenueLeadModel } from '@modules/crm/crm/crm.model';
import { NO_CONSENT } from '@utils/consent';
import { registerGlobalSearchApollo } from '../../globalSearch.apollo';

/**
 * The header search against the real, assembled schema: each kind of record is
 * read through its own console's list resolver as the signed-in person, so what
 * they find is what that console would show them — and nothing else.
 */
const SEARCH = `query ($query: String!, $portals: [String!]) {
  globalSearch(query: $query, portals: $portals) {
    text
    searched
    skipped
    failed
    groups { provider portal entity_key total hits { id title subtitle path url portal } }
  }
}`;

const fakeRequest = { headers: {}, ip: '203.0.113.9', path: '/graphql', method: 'POST', get: () => undefined } as unknown as Request;
const fakeResponse = Object.assign(new EventEmitter(), { setHeader: () => undefined, cookie: () => undefined, clearCookie: () => undefined }) as unknown as Response;
const contextFor = (user: AuthUser | null): GraphQLContext => ({
  req: fakeRequest,
  res: fakeResponse,
  user,
  device_id: null,
  consent: NO_CONSENT,
  noRedis: true,
  isClientGone: () => false,
});

const admin: AuthUser = { id: new Types.ObjectId().toString(), email: 'admin@duncit.test', roles: ['SUPER_ADMIN'] };
const member: AuthUser = { id: new Types.ObjectId().toString(), email: 'member@duncit.test', roles: ['USER'] };

let apollo: ApolloServer<GraphQLContext>;

beforeAll(async () => {
  apollo = new ApolloServer<GraphQLContext>({ typeDefs, resolvers });
  await apollo.start();
  registerGlobalSearchApollo(apollo);
});

afterAll(async () => {
  await apollo.stop();
});

async function search(user: AuthUser | null, variables: Record<string, unknown>) {
  const response = await apollo.executeOperation({ query: SEARCH, variables }, { contextValue: contextFor(user) });
  if (response.body.kind !== 'single') throw new Error('Unexpected incremental response');
  return response.body.singleResult;
}

describe('globalSearch (real schema, real database)', () => {
  it('refuses a request nobody signed in for', async () => {
    const result = await search(null, { query: 'Smash' });
    expect(result.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  });

  it('finds a CRM lead for a person whose roles open the CRM, as that console lists it', async () => {
    await UserRoleModel.create({ user_id: new Types.ObjectId(admin.id), role: 'SUPER_ADMIN' });
    const lead = await VenueLeadModel.create({
      venue_name: 'Smash Arena',
      city: 'Gurugram',
      full_address: 'Plot 12, Sector 44',
      contacts: [{ name: 'Rohit', role: 'Owner', mobile_number: '+919811000001', email: 'rohit@example.com' }],
    });
    const result = await search(admin, { query: 'Smash', portals: ['crm'] });
    expect(result.errors).toBeUndefined();
    const data = result.data?.globalSearch as { searched: number; failed: number; groups: Array<{ provider: string; hits: Array<{ id: string; title: string; path: string; url: string }> }> };
    expect(data.failed).toBe(0);
    const group = data.groups.find((candidate) => candidate.provider === 'crm.venueLead');
    expect(group?.hits).toHaveLength(1);
    expect(group?.hits[0]).toMatchObject({ id: String(lead._id), title: 'Smash Arena', path: `/venue-leads/${String(lead._id)}/view` });
    expect(group?.hits[0].url.endsWith(`/venue-leads/${String(lead._id)}/view`)).toBe(true);
  });

  it('finds nothing in a console the person has no role for, and says it searched no kind there', async () => {
    await VenueLeadModel.create({ venue_name: 'Smash Arena', city: 'Gurugram', full_address: 'Plot 12', contacts: [{ name: 'R', role: 'Owner', mobile_number: '+919811000002' }] });
    const result = await search(member, { query: 'Smash', portals: ['crm'] });
    expect(result.errors).toBeUndefined();
    expect(result.data?.globalSearch).toMatchObject({ groups: [], searched: 0 });
  });

  it('finds nothing for a word that matches no record', async () => {
    const result = await search(admin, { query: 'zzqqxxnomatch', portals: ['crm'] });
    expect(result.errors).toBeUndefined();
    expect(result.data?.globalSearch).toMatchObject({ groups: [], failed: 0 });
  });
});
