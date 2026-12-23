/**
 * The GraphQL layer: each field hands its arguments to the right service in
 * the right order, sign-in comes first except on the public fields, and the
 * Reputation switch, the AI switch and the venue's plan each close what they own.
 */
import { Kind, parse, type ObjectTypeExtensionNode } from 'graphql';
import type { GraphQLContext } from '@context';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { venueFeedbackService as feedback } from '../../reputation.feedbackService';
import { REPUTATION_AI_FIELDS, venueReputationResolvers } from '../../reputation.resolver';
import { venueGoogleReviews as reviews } from '../../reputation.reviews';
import { venueReputationTypeDefs } from '../../reputation.schema';
import { venueReputationService as service } from '../../reputation.service';
import { guest, hex, makeVenue, member as signedIn, refusal, setVenueSmartFlags } from '../reputationTestKit';

type Field = (parent: unknown, args: unknown, ctx: GraphQLContext, info: unknown) => Promise<unknown>;
type Root = 'Query' | 'Mutation';

const run = (root: Root, field: string, args: unknown, ctx: GraphQLContext) =>
  (venueReputationResolvers[root] as unknown as Record<string, Field>)[field]({}, args, ctx, {});

/** The service method replaced by a stand-in that answers 'answer'. */
const stub = (owner: object, method: string) => jest.spyOn(owner as Record<string, () => unknown>, method).mockResolvedValue('answer' as never);

const V = hex();
const R = 'accounts/1/locations/2/reviews/r';
const S = 'device-session';
const ctx = guest();

const ROUTES: Array<[Root, string, Record<string, unknown>, object, string, (c: GraphQLContext, args: Record<string, unknown>) => unknown[]]> = [
  ['Query', 'venueReputationDashboard', { from: 'a', to: 'b' }, service, 'dashboard', (c) => [c, V, { from: 'a', to: 'b' }, S]],
  ['Query', 'venueReputationSettings', {}, service, 'settings', (c) => [c, V, S]],
  ['Query', 'venueOwnerFeedback', { rating: 2, complaint: 'OPEN', page: 3 }, service, 'feedbackList', (c, args) => [c, V, args, S]],
  ['Query', 'venueGoogleStatus', {}, service.google, 'status', (c) => [c, V, S]],
  ['Query', 'venueGoogleLocations', {}, service.google, 'locations', (c) => [c, V, S]],
  ['Query', 'venueGoogleReviews', { page_token: 'p', unanswered_only: true, rating: 1 }, reviews, 'list', (c, args) => [c, V, args, S]],
  ['Query', 'venueGoogleReview', { review_name: R }, reviews, 'get', (c) => [c, V, R, S]],
  ['Query', 'venueReviewReplies', { status: 'PUBLISHED' }, reviews, 'queue', (c) => [c, V, 'PUBLISHED', S]],
  ['Query', 'venueReviewLink', { source: 'TABLE', ref: 'T1' }, service, 'link', (c) => [c, V, 'TABLE', 'T1', S]],
  ['Query', 'myVenueFeedback', {}, feedback, 'mine', (c) => [c, V]],
  ['Query', 'myVenueFeedbackHistory', {}, feedback, 'history', (c) => [c]],
  ['Mutation', 'saveVenueReputationSettings', { input: { ai_enabled: false } }, service, 'saveSettings', (c) => [c, V, { ai_enabled: false }, S]],
  ['Mutation', 'venueGoogleConnectUrl', { login_hint: 'me@cafe.test' }, service.google, 'connectUrl', (c) => [c, V, 'me@cafe.test']],
  ['Mutation', 'chooseVenueGoogleLocation', { location_name: 'locations/2' }, service.google, 'chooseLocation', (c) => [c, V, 'locations/2']],
  ['Mutation', 'disconnectVenueGoogle', {}, service.google, 'disconnect', (c) => [c, V]],
  ['Mutation', 'draftVenueReviewReply', { review_name: R, style: 'CONCISE' }, reviews, 'draft', (c) => [c, V, R, 'CONCISE', S]],
  ['Mutation', 'saveVenueReviewReply', { review_name: R, text: 'Thanks!' }, reviews, 'saveManual', (c) => [c, V, R, 'Thanks!', S]],
  ['Mutation', 'approveVenueReviewReply', { reply_id: 'r1' }, reviews, 'approve', (c) => [c, V, 'r1', S]],
  ['Mutation', 'rejectVenueReviewReply', { reply_id: 'r1' }, reviews, 'reject', (c) => [c, V, 'r1', S]],
  ['Mutation', 'deleteVenueGoogleReply', { review_name: R }, reviews, 'deleteReply', (c) => [c, V, R, S]],
  ['Mutation', 'updateVenueComplaint', { feedback_id: 'f1', input: { status: 'RESOLVED' } }, service, 'updateComplaint', (c) => [c, V, 'f1', { status: 'RESOLVED' }, S]],
  ['Mutation', 'suggestVenueComplaintResolution', { feedback_id: 'f1' }, service, 'suggestResolution', (c) => [c, V, 'f1', S]],
  ['Mutation', 'suggestVenueImprovements', {}, service, 'suggestImprovements', (c) => [c, V, S]],
];

/** Fields anyone may call: a scanned QR, its button, and a venue's public Duncit rating. */
const PUBLIC: Array<[Root, string, Record<string, unknown>, object, string, unknown[]]> = [
  ['Query', 'venueReviewLanding', { venue_id: V, src: 'TABLE', ref: 'T1' }, service, 'landing', [V, 'TABLE', 'T1']],
  ['Mutation', 'recordVenueReviewClick', { venue_id: V, target: 'GOOGLE', src: 'TABLE' }, service, 'click', [V, 'GOOGLE', 'TABLE']],
  ['Query', 'venueDuncitRating', { venue_id: V }, feedback, 'publicSummary', [V]],
];

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('each field', () => {
  it.each(ROUTES)('%s.%s passes its arguments to the service', async (root, field, extra, owner, method, expected) => {
    const spy = stub(owner, method);
    const args = { venue_id: V, deviceSession: S, ...extra };
    expect(await run(root, field, args, ctx)).toBe('answer');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(...expected(ctx, args));
  });

  it.each(PUBLIC)('%s.%s answers without any sign-in', async (root, field, args, owner, method, expected) => {
    const spy = stub(owner, method);
    expect(await run(root, field, args, guest())).toBe('answer');
    expect(spy).toHaveBeenCalledWith(...expected);
  });

  it('refuses every other field to a caller with neither a Duncit session nor a device session', async () => {
    for (const [root, field, extra, owner, method] of ROUTES) {
      const spy = stub(owner, method);
      expect((await refusal(() => run(root, field, { venue_id: V, ...extra }, guest()))).code).toBe('UNAUTHENTICATED');
      expect(spy).not.toHaveBeenCalled();
    }
  });
});

describe('the schema', () => {
  const declared = (root: Root) =>
    parse(venueReputationTypeDefs)
      .definitions.filter((each): each is ObjectTypeExtensionNode => each.kind === Kind.OBJECT_TYPE_EXTENSION && each.name.value === root)
      .flatMap((each) => (each.fields ?? []).map((field) => field.name.value))
      .sort();

  it.each(['Query', 'Mutation'] as const)('declares exactly the %s fields the resolvers answer, each tested above', (root) => {
    const answered = Object.keys(venueReputationResolvers[root]).sort();
    expect(declared(root)).toEqual(answered);
    const tested = [...ROUTES, ...PUBLIC].filter(([r]) => r === root).map(([, field]) => field);
    const submit = root === 'Mutation' ? ['submitVenueFeedback'] : [];
    expect([...tested, ...submit].sort()).toEqual(answered);
  });
});

describe('customer feedback input', () => {
  // Giving feedback needs a signed-in member: the gate refuses a guest before the service is reached.
  const member = signedIn();
  const base = { venue_id: V, experience: 'ATTENDANCE', experience_id: 'e1', overall: 4 };

  it.each([
    ['left out', {}],
    ['sent empty', { categories: null, comment: null, tags: null, follow_up_consent: null }],
  ])('reads optional fields %s as none', async (_label, optional) => {
    const spy = stub(feedback, 'submit');
    await run('Mutation', 'submitVenueFeedback', { input: { ...base, ...optional } }, member);
    expect(spy).toHaveBeenCalledWith(member, { venueId: V, experience: 'ATTENDANCE', experienceId: 'e1', overall: 4, categories: {}, comment: undefined, tags: [], followUpConsent: false });
  });

  it('turns the category list into ratings by category and keeps the rest as given', async () => {
    const spy = stub(feedback, 'submit');
    const input = { ...base, categories: [{ category: 'SERVICE', rating: 5 }, { category: 'AMBIENCE', rating: 3 }], comment: 'Great', tags: ['music'], follow_up_consent: true };
    await run('Mutation', 'submitVenueFeedback', { input }, member);
    expect(spy).toHaveBeenCalledWith(member, {
      venueId: V,
      experience: 'ATTENDANCE',
      experienceId: 'e1',
      overall: 4,
      categories: { SERVICE: 5, AMBIENCE: 3 },
      comment: 'Great',
      tags: ['music'],
      followUpConsent: true,
    });
  });
});

describe('the switches', () => {
  it('with Reputation off, closes every field, the public ones too', async () => {
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.REPUTATION]);
    const settings = stub(service, 'settings');
    const landing = stub(service, 'landing');
    expect((await refusal(() => run('Query', 'venueReputationSettings', { venue_id: V, deviceSession: S }, ctx))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => run('Query', 'venueReviewLanding', { venue_id: V }, guest()))).code).toBe('FEATURE_DISABLED');
    expect(settings).not.toHaveBeenCalled();
    expect(landing).not.toHaveBeenCalled();
  });

  it('with the AI off, closes only the AI fields', async () => {
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.REPUTATION_AI]);
    for (const field of REPUTATION_AI_FIELDS) {
      expect((await refusal(() => run('Mutation', field, { venue_id: V, deviceSession: S, review_name: R, feedback_id: 'f1' }, ctx))).code).toBe('FEATURE_DISABLED');
    }
    const settings = stub(service, 'settings');
    expect(await run('Query', 'venueReputationSettings', { venue_id: V, deviceSession: S }, ctx)).toBe('answer');
    expect(settings).toHaveBeenCalled();
  });

  it('asks for the plan that holds Reputation only on fields that start new work', async () => {
    const venue = await makeVenue('Brew Lab', 'SMART');
    expect(await refusal(() => run('Query', 'venueReviewLink', { venue_id: venue.venueId, source: 'TABLE' }, venue.owner))).toMatchObject({ code: 'VENUE_PLAN_REQUIRED' });
    expect(await refusal(() => run('Mutation', 'suggestVenueImprovements', { venue_id: venue.venueId }, venue.owner))).toMatchObject({ code: 'VENUE_PLAN_REQUIRED' });
    expect(await run('Query', 'venueReputationSettings', { venue_id: venue.venueId }, venue.owner)).toMatchObject({ venue_id: venue.venueId, reply_style: 'FRIENDLY' });
  });
});
