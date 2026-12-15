import type { Request, Response } from 'express';
import { ApolloServer } from '@apollo/server';
import type { AuthUser, GraphQLContext } from '@context';
import { resolvers, typeDefs } from '@modules';
import { NO_CONSENT } from '@utils/consent';
import { UserModel } from '@modules/access/user/user.model';
import { ClubAdminProfileModel } from '@modules/clubs/clubAdminProfile/clubAdminProfile.model';

/**
 * The Onboarding portal's Host and Club Admin dialogs, as the server answers
 * them: the operations they send, through the whole schema, against the test
 * database. The ID documents a switch turns on are stored cleaned and read back.
 */

const ADMIN: AuthUser = { id: '64b7f0c2a1e4c9d3f0a1b2d1', email: 'onboarding@duncit.test', roles: ['SUPER_ADMIN'] };
const request = { headers: {}, ip: '203.0.113.9', path: '/graphql', method: 'POST', get: () => undefined } as unknown as Request;
const response = { setHeader: () => undefined, cookie: () => undefined, clearCookie: () => undefined } as unknown as Response;
const context: GraphQLContext = { req: request, res: response, user: ADMIN, device_id: null, consent: NO_CONSENT, noRedis: true, isClientGone: () => false };

let apollo: ApolloServer<GraphQLContext>;
beforeAll(async () => {
  apollo = new ApolloServer<GraphQLContext>({ typeDefs, resolvers });
  await apollo.start();
});
afterAll(() => apollo.stop());

async function run(query: string, variables: Record<string, unknown>) {
  const { body } = await apollo.executeOperation({ query, variables }, { contextValue: context });
  if (body.kind !== 'single') throw new Error('One answer was expected.');
  return { data: body.singleResult.data as Record<string, any> | null, errors: body.singleResult.errors ?? [] };
}

const DOCS = 'id_documents { kind number image_url }';
const STEP1 = { full_name: 'Asha Rao', email: 'asha@duncit.test', phone: '+919999999999', dob: '' };
const STEP2 = { aadhar_number: '', pan_number: '', passport_photo_url: 'https://i/p.jpg', aadhar_required: false, pan_required: false };
const STEP3 = { police_verification_url: '', full_address: 'MG Road, Lucknow' };
const CREATE = `mutation ($user: ID!, $step1: HostStep1Input!, $step2: HostStep2Input!, $step3: HostStep3Input!) {
  adminCreateHost(target_user_id: $user, step1: $step1, step2: $step2, step3: $step3) { id ${DOCS} }
}`;
const UPDATE = `mutation ($id: ID!, $step1: HostStep1Input!, $step2: HostStep2Input!, $step3: HostStep3Input!) {
  adminUpdateHost(host_doc_id: $id, step1: $step1, step2: $step2, step3: $step3) { id ${DOCS} }
}`;

const newUser = async (tag: string) => String((await UserModel.create({ auth: { email: `${tag}@duncit.test` }, profile: { first_name: 'Asha' } }))._id);

describe('Host dialog ID documents over GraphQL', () => {
  it('stores the switched-on documents cleaned and reads them back on the host', async () => {
    const step2 = { ...STEP2, id_documents: [{ kind: 'DRIVING_LICENCE', number: 'MH-02 2008 0012345', image_url: 'https://i/dl.jpg' }] };
    const created = await run(CREATE, { user: await newUser('host-dl'), step1: STEP1, step2, step3: STEP3 });
    expect(created.errors).toEqual([]);
    expect(created.data?.adminCreateHost.id_documents).toEqual([{ kind: 'DRIVING_LICENCE', number: 'MH0220080012345', image_url: 'https://i/dl.jpg' }]);

    const read = await run(`query ($id: ID!) { host(host_doc_id: $id) { ${DOCS} } }`, { id: created.data?.adminCreateHost.id });
    expect(read.data?.host.id_documents).toEqual(created.data?.adminCreateHost.id_documents);
  });

  it('answers BAD_USER_INPUT for a wrong number and keeps what was stored', async () => {
    const created = await run(CREATE, { user: await newUser('host-bad'), step1: STEP1, step2: STEP2, step3: STEP3 });
    const id = created.data?.adminCreateHost.id;
    const bad = await run(UPDATE, { id, step1: STEP1, step2: { ...STEP2, id_documents: [{ kind: 'VOTER_ID', number: '12' }] }, step3: STEP3 });
    expect(bad.errors.map((error) => [error.message, error.extensions?.code])).toEqual([['Voter ID number is not valid', 'BAD_USER_INPUT']]);
    const read = await run(`query ($id: ID!) { host(host_doc_id: $id) { ${DOCS} } }`, { id });
    expect(read.data?.host.id_documents).toEqual([]);
  });

  it('refuses a document kind the schema does not offer before anything runs', async () => {
    const step2 = { ...STEP2, id_documents: [{ kind: 'RATION_CARD', number: '123456' }] };
    const refused = await run(CREATE, { user: await newUser('host-kind'), step1: STEP1, step2, step3: STEP3 });
    expect(refused.data).toBeUndefined();
    expect(refused.errors[0].message).toContain('RATION_CARD');
  });
});

describe('Club Admin dialog ID documents over GraphQL', () => {
  it('stores the switched-on documents cleaned, and an empty list switches them off', async () => {
    const profile = await ClubAdminProfileModel.create({ user_id: await newUser('club-admin') });
    const save = `mutation ($id: ID!, $input: UpdateClubAdminProfileInput!) { updateClubAdminProfile(id: $id, input: $input) { ${DOCS} } }`;

    const saved = await run(save, { id: String(profile._id), input: { id_documents: [{ kind: 'PASSPORT', number: 'k1234567', image_url: '' }] } });
    expect(saved.errors).toEqual([]);
    expect(saved.data?.updateClubAdminProfile.id_documents).toEqual([{ kind: 'PASSPORT', number: 'K1234567', image_url: '' }]);

    const read = await run(`query ($id: ID!) { clubAdminProfile(id: $id) { ${DOCS} } }`, { id: String(profile._id) });
    expect(read.data?.clubAdminProfile.id_documents).toEqual([{ kind: 'PASSPORT', number: 'K1234567', image_url: '' }]);

    const cleared = await run(save, { id: String(profile._id), input: { id_documents: [] } });
    expect(cleared.data?.updateClubAdminProfile.id_documents).toEqual([]);
  });
});
