/**
 * The calendar resolvers' gate: an editor reads, checks, moves and labels; only
 * a manager saves the settings, and whether the caller may change what is
 * already cleared to go out is told to the service. The services are faked;
 * only the gate and what it hands on are under test.
 */
jest.mock('@modules/crm/marketing/social/social.calendar.bulk', () => ({
  socialCalendarBulk: { remove: jest.fn(), reschedule: jest.fn(), toDrafts: jest.fn(), label: jest.fn() },
}));
jest.mock('@modules/crm/marketing/social/social.quality', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.quality'),
  socialQualityService: { check: jest.fn(), checkDraft: jest.fn(), get: jest.fn() },
}));
jest.mock('@modules/crm/marketing/social/social.quality.report', () => ({ qualityReport: jest.fn() }));
jest.mock('@modules/crm/marketing/social/social.calendar.times', () => ({ nextFreeTimes: jest.fn(), suggestedTimes: jest.fn(), weeklyGoals: jest.fn() }));

import { makeContext } from '@test/harness';
import { socialCalendarBulk } from '../../social.calendar.bulk';
import { QUALITY_PARAMETER_LIBRARY } from '../../social.calendar.settings';
import { nextFreeTimes, suggestedTimes, weeklyGoals } from '../../social.calendar.times';
import { socialPublishResolvers } from '../../social.publish.resolver';
import { socialQualityService } from '../../social.quality';
import { qualityReport } from '../../social.quality.report';

const Q = socialPublishResolvers.Query;
const M = socialPublishResolvers.Mutation;
const bulk = socialCalendarBulk as unknown as Record<string, jest.Mock>;
const quality = socialQualityService as unknown as Record<string, jest.Mock>;
const editor = () => makeContext({ roles: ['MARKETING_EDITOR'] });
const manager = () => makeContext({ roles: ['MARKETING_MANAGER'] });
const member = () => makeContext({ roles: ['USER'] });
const POSTS = [{ kind: 'PLANNED' as const, id: 'p1' }];

beforeEach(() => jest.clearAllMocks());

describe('reading', () => {
  it('gives an editor the settings with the ready-made parameters', async () => {
    const settings = await Q.socialCalendarSettings({}, {}, editor());
    expect(settings.quality_parameter_library).toEqual(QUALITY_PARAMETER_LIBRARY);
    expect(settings.quality_parameters.length).toBeGreaterThan(0);
  });

  it('passes an editor’s questions on', () => {
    const ctx = editor();
    Q.socialPostQuality({}, { kind: 'PUBLISHED', id: 's1' }, ctx);
    Q.socialQualityReport({}, { from: 'a', to: 'b', platform: 'X' }, ctx);
    Q.socialNextFreeTimes({}, {}, ctx);
    Q.socialNextFreeTimes({}, { platforms: ['X'], count: 3 }, ctx);
    Q.socialSuggestedTimes({}, { platform: 'X' }, ctx);
    Q.socialWeeklyGoals({}, {}, ctx);
    expect(quality.get).toHaveBeenCalledWith({ kind: 'PUBLISHED', id: 's1' });
    expect(qualityReport).toHaveBeenCalledWith('a', 'b', 'X');
    expect(nextFreeTimes).toHaveBeenNthCalledWith(1, [], 1);
    expect(nextFreeTimes).toHaveBeenNthCalledWith(2, ['X'], 3);
    expect(suggestedTimes).toHaveBeenCalledWith('X');
    expect(weeklyGoals).toHaveBeenCalledWith();
  });
});

describe('changing', () => {
  it('lets only a manager save the settings', async () => {
    await expect(M.saveSocialCalendarSettings({}, { input: { quality_min_score: 80 } }, editor())).rejects.toThrow(/access denied/i);
    const saved = await M.saveSocialCalendarSettings({}, { input: { quality_min_score: 80 } }, manager());
    expect(saved).toMatchObject({ quality_min_score: 80, quality_parameter_library: QUALITY_PARAMETER_LIBRARY });
  });

  it('checks quality in the caller’s name, and a draft with only its words', () => {
    const ctx = editor();
    M.checkSocialPostsQuality({}, { posts: POSTS }, ctx);
    expect(quality.check).toHaveBeenCalledWith(POSTS, ctx.user?.id);
    M.checkSocialDraftQuality({}, { input: { platforms: ['X'], text: ' Come run ' } }, ctx);
    expect(quality.checkDraft).toHaveBeenCalledWith({ platforms: ['X'], text: 'Come run', captions: [], media: [], post_type: 'FEED', first_comment: '' }, ctx.user?.id);
  });

  it('tells the service who asked and whether they publish', () => {
    const ctx = editor();
    const boss = manager();
    M.deleteSocialCalendarPosts({}, { posts: POSTS }, ctx);
    M.deleteSocialCalendarPosts({}, { posts: POSTS, from_networks: true }, boss);
    expect(bulk.remove).toHaveBeenNthCalledWith(1, POSTS, false, { id: ctx.user?.id, publisher: false });
    expect(bulk.remove).toHaveBeenNthCalledWith(2, POSTS, true, { id: boss.user?.id, publisher: true });
    M.rescheduleSocialPosts({}, { ids: ['p1'], shift_minutes: 30 }, ctx);
    expect(bulk.reschedule).toHaveBeenCalledWith(['p1'], { scheduled_at: undefined, shift_minutes: 30 }, { id: ctx.user?.id, publisher: false });
    M.moveSocialPostsToDrafts({}, { ids: ['p1'] }, ctx);
    expect(bulk.toDrafts).toHaveBeenCalledWith(['p1'], { id: ctx.user?.id, publisher: false });
    M.labelSocialPosts({}, { ids: ['p1'] }, ctx);
    M.labelSocialPosts({}, { ids: ['p1'], add: ['Event'], remove: ['Tips'] }, ctx);
    expect(bulk.label).toHaveBeenNthCalledWith(1, ['p1'], [], [], expect.anything());
    expect(bulk.label).toHaveBeenNthCalledWith(2, ['p1'], ['Event'], ['Tips'], expect.anything());
  });

  it('keeps everyone else out', async () => {
    const ctx = member();
    await expect(Q.socialCalendarSettings({}, {}, ctx)).rejects.toThrow(/access denied/i);
    expect(() => Q.socialQualityReport({}, { from: 'a', to: 'b' }, ctx)).toThrow(/access denied/i);
    expect(() => Q.socialPostQuality({}, POSTS[0], ctx)).toThrow(/access denied/i);
    expect(() => Q.socialNextFreeTimes({}, {}, ctx)).toThrow(/access denied/i);
    expect(() => Q.socialSuggestedTimes({}, {}, ctx)).toThrow(/access denied/i);
    expect(() => Q.socialWeeklyGoals({}, {}, ctx)).toThrow(/access denied/i);
    expect(() => M.checkSocialPostsQuality({}, { posts: POSTS }, ctx)).toThrow(/access denied/i);
    expect(() => M.checkSocialDraftQuality({}, { input: { platforms: [], text: 'x' } }, ctx)).toThrow(/access denied/i);
    expect(() => M.deleteSocialCalendarPosts({}, { posts: POSTS }, ctx)).toThrow(/access denied/i);
    expect(() => M.rescheduleSocialPosts({}, { ids: ['p1'] }, ctx)).toThrow(/access denied/i);
    expect(() => M.moveSocialPostsToDrafts({}, { ids: ['p1'] }, ctx)).toThrow(/access denied/i);
    expect(() => M.labelSocialPosts({}, { ids: ['p1'] }, ctx)).toThrow(/access denied/i);
    for (const fn of Object.values({ ...bulk, ...quality })) expect(fn).not.toHaveBeenCalled();
  });
});
