/**
 * The Partners training is a member video that is also filed under the Partners
 * portal: the partners watch it in the apps, the staff who onboard them find it
 * in the Learning console. A staff-only video never leaves the console.
 */
import { makeContext } from '@test/harness';
import { enableSupport } from '@test/feature-flags';
import { TutorialTopicModel } from '../../tutorial.model';
import { tutorialResolvers } from '../../tutorial.resolver';
import { newId, refusal, tutorial } from './tutorial.helpers';

const { Query, Mutation } = tutorialResolvers;
const as = (...roles: string[]) => makeContext({ id: newId(), roles });
const titles = (page: { rows: { title: string }[] }) => page.rows.map((row) => row.title);

beforeEach(enableSupport);

/** A member video filed under Partners, a staff-only one under Partners, and a member video filed under no portal. */
async function library() {
  await tutorial({ title: 'Open your venue', audience: 'PUBLIC', portal: 'partners', playlist: 'Venues', apps: ['venue'] });
  await tutorial({ title: 'Partner payouts (staff)', audience: 'STAFF', portal: 'partners', playlist: 'Money', apps: ['venue'] });
  await tutorial({ title: 'Join a pod', apps: ['venue'] });
}

describe('a member video filed under Partners', () => {
  it('is listed for the staff who onboard partners, next to the staff-only ones', async () => {
    await library();
    for (const role of ['ONBOARDING_MANAGER', 'ALL_VENUES_ACCESS', 'ALL_HOSTS_ACCESS']) {
      const page = await Query.staffLearnings({}, { portal: 'partners' }, as(role));
      expect(titles(page).sort()).toEqual(['Open your venue', 'Partner payouts (staff)']);
    }
    expect(titles(await Query.staffLearnings({}, { portal: 'partners' }, as('LEARNING_MANAGER'))).sort()).toEqual(['Open your venue', 'Partner payouts (staff)']);
  });

  it('is in the member feed and under its app, while the staff-only one is not', async () => {
    await library();
    const member = as('USER');
    expect(titles(await Query.tutorials({}, {}, member)).sort()).toEqual(['Join a pod', 'Open your venue']);
    expect(titles(await Query.tutorials({}, { app: 'venue' }, member)).sort()).toEqual(['Join a pod', 'Open your venue']);
    expect((await refusal(() => Query.tutorials({}, { app: 'venue' }, makeContext()))).extensions.code).toBe('UNAUTHENTICATED');
  });

  it('stays out of the portals of staff who do not work with partners', async () => {
    await library();
    expect((await refusal(() => Query.staffLearnings({}, { portal: 'partners' }, as('CRM_MANAGER')))).extensions.code).toBe('FORBIDDEN');
    expect(titles(await Query.staffLearnings({}, {}, as('CRM_MANAGER')))).toEqual([]);
    expect((await refusal(() => Query.staffLearnings({}, {}, as('USER')))).extensions.code).toBe('FORBIDDEN');
  });

  it('counts in the Partners row of the portals, whatever its audience', async () => {
    await library();
    const portals = await Query.staffLearningPortals({}, {}, as('ONBOARDING_MANAGER'));
    expect(portals.find((row) => row.portal === 'partners')).toMatchObject({ count: 2, row_count: 2 });
  });
});

describe('saving a member video under a portal', () => {
  beforeEach(async () => {
    await TutorialTopicModel.create({ key: 'joining', label: 'Joining pods' });
  });

  const input = (over: Record<string, unknown> = {}) => ({
    title: 'Open your venue',
    topic: 'joining',
    language: 'en',
    video_url: 'https://ik.imagekit.io/duncit/production/support/tutorials/join.mp4',
    audience: 'PUBLIC',
    portal: 'partners',
    playlist: 'Venues',
    ...over,
  });

  it('keeps the portal and playlist of a PUBLIC video', async () => {
    const saved = await Mutation.createTutorial({}, { input: input() }, as('SUPPORT_MANAGER'));
    expect(saved).toMatchObject({ audience: 'PUBLIC', portal: 'partners', playlist: 'Venues' });
  });

  it('keeps the stored portal when a PUBLIC video is saved without one, and clears it when sent empty', async () => {
    const support = as('SUPPORT_MANAGER');
    const saved = await Mutation.createTutorial({}, { input: input() }, support);
    const { portal: _omitted, ...withoutPortal } = input({ title: 'Renamed' });
    const kept = await Mutation.updateTutorial({}, { tutorial_id: saved.id, input: withoutPortal }, support);
    expect(kept).toMatchObject({ title: 'Renamed', portal: 'partners' });
    const cleared = await Mutation.updateTutorial({}, { tutorial_id: saved.id, input: input({ portal: '' }) }, support);
    expect(cleared.portal).toBeNull();
  });

  it('refuses a portal that is not on the list, member video or not', async () => {
    const error = await refusal(() => Mutation.createTutorial({}, { input: input({ portal: 'mweb' }) }, as('SUPPORT_MANAGER')));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(error.extensions.errors).toContain('Pick the portal from the list');
  });

  it('never lets the Learning manager write a member video, whatever its portal', async () => {
    const error = await refusal(() => Mutation.createTutorial({}, { input: input() }, as('LEARNING_MANAGER')));
    expect(error.extensions.code).toBe('FORBIDDEN');
  });
});
