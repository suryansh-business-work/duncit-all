import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { OnboardingQuestionModel } from '../../onboardingQuestion.model';
import { onboardingQuestionResolvers as resolvers } from '../../onboardingQuestion.resolver';
import { onboardingQuestionService as service } from '../../onboardingQuestion.service';

const as = (roles: string[]) => ({ user: { id: new Types.ObjectId().toString(), roles } }) as unknown as GraphQLContext;
const manager = as(['ONBOARDING_MANAGER']);
const outsider = as(['SUPPORT_MANAGER']);
const signedOut = { user: null } as unknown as GraphQLContext;

const venueCommission = {
  kind: 'VENUE',
  question: 'What commission does Duncit take?',
  answer: 'The venue commission set on the offer, shown before the venue accepts.',
  tags: ['commission', ' money ', 'commission', ''],
};

const codeOf = async (promise: unknown) => {
  try {
    await promise;
  } catch (err) {
    return (err as { extensions?: { code?: string; errors?: string[] } }).extensions;
  }
  throw new Error('expected the call to be refused');
};

describe('onboarding questions — authoring', () => {
  it('creates a question with trimmed, de-duplicated tags and the defaults filled in', async () => {
    const created = await resolvers.Mutation.createOnboardingQuestion({}, { input: venueCommission }, manager);

    expect(created).toMatchObject({
      kind: 'VENUE',
      question: venueCommission.question,
      tags: ['commission', 'money'],
      is_active: true,
      sort_order: 0,
    });
    expect(await resolvers.Query.onboardingQuestion({}, { id: created.id }, manager)).toMatchObject({ id: created.id });
  });

  it('refuses a blank answer with a field-level message and saves nothing', async () => {
    const ext = await codeOf(
      resolvers.Mutation.createOnboardingQuestion({}, { input: { ...venueCommission, answer: '   ' } }, manager)
    );

    expect(ext?.code).toBe('BAD_USER_INPUT');
    expect(ext?.errors?.join(' ')).toMatch(/Answer is required/);
    expect(await OnboardingQuestionModel.countDocuments()).toBe(0);
  });

  it('refuses an unknown kind, a negative sort order and too many tags', async () => {
    const ext = await codeOf(
      service.create({
        ...venueCommission,
        kind: 'PET',
        sort_order: -1,
        tags: Array.from({ length: 11 }, (_, i) => `t${i}`),
      })
    );

    expect(ext?.code).toBe('BAD_USER_INPUT');
    const messages = ext?.errors?.join(' ') ?? '';
    expect(messages).toMatch(/Pick who this question is for/);
    expect(messages).toMatch(/cannot be negative/);
    expect(messages).toMatch(/At most 10 tags/);
  });

  it('updates every field and hides a question from the AI when switched off', async () => {
    const created = await service.create(venueCommission);

    const updated = await resolvers.Mutation.updateOnboardingQuestion(
      {},
      { id: created.id, input: { ...venueCommission, kind: 'HOST', answer: 'Hosts keep their ticket share.', is_active: false, sort_order: 3 } },
      manager
    );

    expect(updated).toMatchObject({ kind: 'HOST', answer: 'Hosts keep their ticket share.', is_active: false, sort_order: 3 });
    expect(await service.knowledge()).toEqual([]);
  });

  it('answers NOT_FOUND for a missing or malformed id on update and delete, and null on read', async () => {
    const missing = new Types.ObjectId().toString();

    expect((await codeOf(service.update(missing, venueCommission)))?.code).toBe('NOT_FOUND');
    expect((await codeOf(service.update('not-an-id', venueCommission)))?.code).toBe('NOT_FOUND');
    expect((await codeOf(service.remove(missing)))?.code).toBe('NOT_FOUND');
    expect((await codeOf(service.remove('not-an-id')))?.code).toBe('NOT_FOUND');
    expect(await service.getById('not-an-id')).toBeNull();
    expect(await service.getById(missing)).toBeNull();
  });

  it('deletes a question', async () => {
    const created = await service.create(venueCommission);

    expect(await resolvers.Mutation.deleteOnboardingQuestion({}, { id: created.id }, manager)).toBe(true);
    expect(await OnboardingQuestionModel.countDocuments()).toBe(0);
  });
});

describe('onboarding questions — table and knowledge', () => {
  beforeEach(async () => {
    await service.create({ kind: 'GENERAL', question: 'How long does onboarding take?', answer: 'About a week.', sort_order: 1 });
    await service.create(venueCommission);
    await service.create({ kind: 'HOST', question: 'Do hosts need a venue?', answer: 'No, Duncit can find one.', is_active: false });
  });

  it('searches question, answer and tags, and filters by kind', async () => {
    const byTag = await resolvers.Query.onboardingQuestionsTable({}, { query: { search: 'money' } }, manager);
    expect(byTag.rows.map((row) => row.kind)).toEqual(['VENUE']);

    const byKind = await service.table({ filters: [{ field: 'kind', op: 'in', values: ['GENERAL', 'HOST'] }] });
    expect(byKind.total).toBe(2);
    // Default order is the team's sort order first.
    expect(byKind.rows.map((row) => row.kind)).toEqual(['HOST', 'GENERAL']);
  });

  it('gives the AI only the active questions', async () => {
    const knowledge = await service.knowledge();

    expect(knowledge.map((entry) => entry.kind).sort()).toEqual(['GENERAL', 'VENUE']);
    expect(knowledge.find((entry) => entry.kind === 'VENUE')?.tags).toEqual(['commission', 'money']);
  });
});

describe('onboarding questions — access', () => {
  const calls: Array<[string, (ctx: GraphQLContext) => unknown]> = [
    ['table', (ctx) => resolvers.Query.onboardingQuestionsTable({}, {}, ctx)],
    ['read', (ctx) => resolvers.Query.onboardingQuestion({}, { id: new Types.ObjectId().toString() }, ctx)],
    ['create', (ctx) => resolvers.Mutation.createOnboardingQuestion({}, { input: venueCommission }, ctx)],
    ['update', (ctx) => resolvers.Mutation.updateOnboardingQuestion({}, { id: 'x', input: venueCommission }, ctx)],
    ['delete', (ctx) => resolvers.Mutation.deleteOnboardingQuestion({}, { id: 'x' }, ctx)],
  ];

  it.each(calls)('refuses %s to someone outside the onboarding team', async (_name, call) => {
    expect((await codeOf((async () => call(outsider))()))?.code).toBe('FORBIDDEN');
  });

  it.each(calls)('refuses %s when signed out', async (_name, call) => {
    expect((await codeOf((async () => call(signedOut))()))?.code).toBe('UNAUTHENTICATED');
  });

  it('lets a super admin read the table', async () => {
    const page = await resolvers.Query.onboardingQuestionsTable({}, {}, as(['SUPER_ADMIN']));
    expect(page.total).toBe(0);
  });
});
