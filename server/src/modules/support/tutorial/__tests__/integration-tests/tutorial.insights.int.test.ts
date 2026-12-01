/**
 * Support › Learnings › Insights: every figure counted from the members' own
 * rows over the asked days, for all videos or one.
 */
import { appFormat } from '@utils/app-time';
import { inSequence } from '@utils/in-sequence';
import { makeContext } from '@test/harness';
import { ShortLinkModel } from '@modules/crm/marketing/shortLink.model';
import { ShortLinkClickModel } from '@modules/crm/marketing/shortLinkClick.model';
import { shareKey } from '@modules/crm/marketing/shortLink.share';
import { TutorialActivityModel, TutorialLikeModel, TutorialViewModel } from '../../tutorialEngagement.model';
import { tutorialEngagementService } from '../../tutorialEngagement.service';
import { tutorialReactionService } from '../../tutorialReaction.service';
import { tutorialResolvers } from '../../tutorial.resolver';
import { changeSettings, newId, refusal, tutorial } from './tutorial.helpers';

const { Query } = tutorialResolvers;
const staff = () => makeContext({ id: newId(), roles: ['SUPPORT_MANAGER'] });
const today = appFormat(new Date(), 'yyyy-MM-dd');
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const from = appFormat(daysAgo(6), 'yyyy-MM-dd');
const report = (tutorial_id?: string) => Query.tutorialInsights({}, { from, to: today, tutorial_id }, staff());

beforeAll(async () => {
  await TutorialActivityModel.createIndexes();
});

describe('tutorialInsights', () => {
  it('is for Support only', async () => {
    const call = () => Query.tutorialInsights({}, { from, to: today }, makeContext({ id: newId(), roles: ['USER'] }));
    expect((await refusal(call)).extensions.code).toBe('FORBIDDEN');
  });

  it('counts people, completions, ratings and shared-link clicks in the window', async () => {
    await changeSettings({ allow_download: true });
    const one = await tutorial({ title: 'One' });
    const two = await tutorial({ title: 'Two', language: 'hi', topic: 'joining' });
    const [a, b] = [newId(), newId()];
    await inSequence([a, b], async (member) => {
      await tutorialReactionService.recordPlay(member, one.id);
      await tutorialEngagementService.markWatched(member, one.id, member === b);
    });
    await tutorialReactionService.recordPlay(a, two.id);
    await tutorialEngagementService.markWatched(a, two.id);
    await tutorialEngagementService.toggleLike(a, one.id);
    await tutorialEngagementService.addComment(a, one.id, 'Nice');
    await tutorialReactionService.toggleSave(b, one.id);
    await tutorialReactionService.recordShare(b, one.id);
    await tutorialReactionService.download(b, one.id);
    await tutorialReactionService.rate(a, one.id, true);
    await tutorialReactionService.rate(b, one.id, false);
    const link = await ShortLinkModel.create({
      code: 'learn123', label: 'Learning', destination_url: 'https://duncit.test/learnings', source: 'DIRECT_LINK_SHARE', medium: 'REFERRAL',
      campaign_id: 'share_x', utm_campaign: 'x', utm_source: 's', utm_medium: 'm', share_target: 'TUTORIAL', share_key: shareKey('TUTORIAL', one.id),
    });
    await ShortLinkClickModel.collection.insertOne({ click_id: 'c1', code: 'learn123', short_link_id: link._id, clicked_at: new Date() } as never);
    await ShortLinkClickModel.collection.insertOne({ click_id: 'c2', code: 'learn123', short_link_id: link._id, clicked_at: daysAgo(40) } as never);

    const all = await report();
    expect(all).toMatchObject({
      plays: 3, views: 3, completed_views: 2, unique_viewers: 2, likes: 1, comments: 1, saves: 1, shares: 1, downloads: 1,
      helpful: 1, not_helpful: 1, link_clicks: 1, helpful_rate: 50, completion_rate: 66.7, total_tutorials: 2, published_tutorials: 2,
    });
    expect(all.daily).toHaveLength(7);
    expect(all.daily.at(-1)).toMatchObject({ date: today, views: 3, plays: 3, shares: 1 });
    expect(all.daily[0]).toMatchObject({ date: from, views: 0 });
    expect(all.top_tutorials.map((row) => [row.title, row.views])).toEqual([['One', 2], ['Two', 1]]);
    expect(all.by_topic).toEqual([{ key: 'joining', label: 'Joining pods', views: 3, plays: 3 }]);
    expect(all.by_language.map((group) => [group.key, group.views])).toEqual([['en', 2], ['hi', 1]]);

    const single = await report(two.id);
    expect(single).toMatchObject({ plays: 1, views: 1, likes: 0, link_clicks: 0, completion_rate: 100, helpful_rate: 0 });
    expect(single.top_tutorials).toHaveLength(1);
  });

  it('leaves out what happened before the window', async () => {
    const { id, doc } = await tutorial();
    await TutorialViewModel.create({ tutorial_id: doc._id, user_id: newId(), watched_at: daysAgo(30) });
    await TutorialLikeModel.collection.insertOne({ tutorial_id: doc._id, user_id: doc._id, created_at: daysAgo(30) } as never);
    expect(await report(id)).toMatchObject({ views: 0, likes: 0, unique_viewers: 0, completion_rate: 0 });
  });

  it('refuses a missing, malformed or reversed window and an unknown learning', async () => {
    const ask = (args: { from: string; to: string; tutorial_id?: string }) => refusal(() => Query.tutorialInsights({}, args, staff()));
    expect((await ask({ from: '', to: today })).extensions.code).toBe('BAD_USER_INPUT');
    expect((await ask({ from: '01-12-2026', to: today })).extensions.code).toBe('BAD_USER_INPUT');
    expect((await ask({ from: today, to: from })).extensions.code).toBe('BAD_USER_INPUT');
    expect((await ask({ from, to: today, tutorial_id: newId() })).extensions.code).toBe('NOT_FOUND');
  });

  it('reads an empty library as zeros', async () => {
    expect(await report()).toMatchObject({ plays: 0, total_tutorials: 0, top_tutorials: [], by_topic: [], link_clicks: 0 });
  });
});
