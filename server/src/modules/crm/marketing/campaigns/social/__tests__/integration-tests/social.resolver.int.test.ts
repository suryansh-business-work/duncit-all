/**
 * Campaigns of posts as the Marketing console and the MCP tools call them: who
 * may do what, what each call answers, and what a refusal says. The calls go
 * through the real schema, so what a resolver returns is what the type promises.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
jest.mock('@modules/crm/marketing/social/social.publisher', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.publisher'),
  publishNow: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.media.check', () => ({ mediaReachProblems: jest.fn(async () => []) }));

import { GraphQLError } from 'graphql';
import { ClientError } from 'graphql-request';
import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { makeContext, signToken, startTestServer, type TestServer } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { MarketingRunModel } from '../../../../runs/marketingRun.model';
import { publishNow } from '../../../../social/social.publisher';
import { sealToken } from '../../../../social/social.tokens';
import { SOCIAL_CAMPAIGN_ROLES } from '../../../campaign.access';
import { campaignResolvers } from '../../../campaign.resolver';
import { forgetCampaignSettings } from '../../../campaignSettings.service';
import * as service from '../../social.service';
import { campaignSocialResolvers } from '../../social.resolver';
import { MarketingSocialCampaignModel } from '../../socialCampaign.model';
import { NOW, answer, network } from '../fakeNetwork';
import { IMAGE, campaignOf, click, connected, indexesBuilt, inHours, postsIn, publish, published, stored, trackedLink } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const { Query, Mutation } = campaignSocialResolvers;
const send = publishNow as jest.Mock;

const MANAGER = { id: new Types.ObjectId().toHexString(), email: 'manager@duncit.com', roles: ['MARKETING_MANAGER'] };
const EDITOR = { id: new Types.ObjectId().toHexString(), email: 'editor@duncit.com', roles: ['MARKETING_EDITOR'] };

let server: TestServer;
let account = '';
beforeAll(async () => {
  server = await startTestServer();
}, 180_000);
afterAll(() => server.stop());
beforeEach(async () => {
  network.mockReset();
  send.mockReset().mockResolvedValue(undefined);
  forgetCampaignSettings();
  // A session opens only what its account still may do, so each has one.
  await UserModel.create([MANAGER, EDITOR].map(({ id, email, roles }) => ({ _id: id, auth: { email }, profile: { first_name: 'Asha', last_name: 'Rao' }, metadata: { role_keys: roles } })));
  account = await connected('INSTAGRAM');
});
afterEach(() => jest.restoreAllMocks());

const input = (over: Record<string, unknown> = {}) => ({
  channel: 'INSTAGRAM' as const,
  name: 'Diwali dogs',
  account_ids: [account],
  posts: [{ text: 'One https://duncit.com/pods', media: [IMAGE] }],
  schedule: { when: 'DRAFT' as const },
  ...over,
});

const ask = <T>(query: string, variables: Record<string, unknown> = {}, who = MANAGER) => server.client(signToken(who)).request<T>(query, variables);

/** What a refused call says, as a client reads it. */
async function refusal(work: Promise<unknown>) {
  try {
    await work;
  } catch (error) {
    if (!(error instanceof ClientError)) throw error;
    const [{ message, extensions }] = error.response.errors ?? [];
    return { message, extensions: extensions as Record<string, unknown> };
  }
  throw new Error('it was not refused');
}

const SAVE = /* GraphQL */ `
  mutation ($input: SocialCampaignInput!) {
    saveSocialCampaign(input: $input) {
      id
      channel
      name
      state
      scheduled_at
      hold_reason
      audience { kind name }
      stats { total sent opened clicked revenue }
      actions
    }
  }
`;
interface Saved {
  saveSocialCampaign: { id: string; state: string; scheduled_at: string | null; hold_reason: string; actions: string[]; audience: { kind: string; name: string }; stats: { total: number } };
}
const save = async (over: Record<string, unknown> = {}, who = MANAGER) => (await ask<Saved>(SAVE, { input: input(over) }, who)).saveSocialCampaign;

describe('who may call', () => {
  const ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'COMMUNICATIONS_MANAGER', 'CRM_MANAGER', 'FINANCE_MANAGER', 'SUPPORT_USER', 'ZONAL_ADMIN', 'USER'];
  type Call = (ctx: GraphQLContext) => unknown;

  /** Refused as that role, or let through to whatever the call then answers. */
  const isRefused = async (call: Call, ctx: GraphQLContext): Promise<boolean> => {
    try {
      await call(ctx);
      return false;
    } catch (error) {
      return error instanceof GraphQLError && ['FORBIDDEN', 'UNAUTHENTICATED'].includes(String(error.extensions.code));
    }
  };

  it.each<[string, Call]>([
    ['socialCampaignNetworks', (ctx) => Query.socialCampaignNetworks(null, null, ctx)],
    ['socialCampaignInsights', (ctx) => Query.socialCampaignInsights(null, { channel: 'INSTAGRAM', id: 'nobody' }, ctx)],
    ['saveSocialCampaign', (ctx) => Mutation.saveSocialCampaign(null, { input: input() }, ctx)],
    ['refreshSocialCampaignInsights', (ctx) => Mutation.refreshSocialCampaignInsights(null, { id: 'nobody' }, ctx)],
    ['socialCampaignDeletedPosts', (ctx) => Query.socialCampaignDeletedPosts(null, null, ctx)],
    ['acknowledgeSocialCampaignDeletions', (ctx) => Mutation.acknowledgeSocialCampaignDeletions(null, { id: 'nobody' }, ctx)],
    ['acknowledgeSocialChannelDeletions', (ctx) => Mutation.acknowledgeSocialChannelDeletions(null, { channel: 'INSTAGRAM' }, ctx)],
    ['launchCampaign', (ctx) => campaignResolvers.Mutation.launchCampaign(null, { channel: 'INSTAGRAM', id: 'nobody', schedule: { when: 'NOW' } }, ctx)],
    ['cancelCampaign', (ctx) => campaignResolvers.Mutation.cancelCampaign(null, { channel: 'X', id: 'nobody' }, ctx)],
    ['retryCampaign', (ctx) => campaignResolvers.Mutation.retryCampaign(null, { channel: 'YOUTUBE', id: 'nobody' }, ctx)],
    ['deleteCampaign', (ctx) => campaignResolvers.Mutation.deleteCampaign(null, { channel: 'THREADS', id: 'nobody' }, ctx)],
    ['campaignDetail', (ctx) => campaignResolvers.Query.campaignDetail(null, { channel: 'LINKEDIN', id: 'nobody' }, ctx)],
  ])('%s: the seats that write posts, and nobody else', async (_name, call) => {
    expect(await isRefused(call, makeContext())).toBe(true);
    const through: string[] = [];
    for (const role of ROLES) if (!(await isRefused(call, makeContext({ roles: [role] })))) through.push(role);
    expect(through.sort()).toEqual([...SOCIAL_CAMPAIGN_ROLES].sort());
  });
});

describe('saveSocialCampaign', () => {
  it('keeps a draft, and answers with the campaign as every screen shows it', async () => {
    const saved = await save();
    expect(saved).toMatchObject({ channel: 'INSTAGRAM', name: 'Diwali dogs', state: 'DRAFT', scheduled_at: null, audience: { kind: 'FOLLOWERS', name: 'Duncit INSTAGRAM' }, actions: ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE'] });
    expect((await stored(saved.id)).created_by).toBe(MANAGER.id);
    expect(send).not.toHaveBeenCalled();
  });

  it('publishes now, with the links the campaign’s own', async () => {
    const saved = await save({ schedule: { when: 'NOW' } });
    expect(saved).toMatchObject({ state: 'SENDING', scheduled_at: null, stats: { total: 1200 }, actions: ['CANCEL', 'DUPLICATE'] });
    const [post] = await postsIn(saved.id);
    expect(send).toHaveBeenCalledWith(String(post._id), MANAGER.id);
    expect(post.text).toBe(`One ${(await stored(saved.id)).links[0].short_url}`);
  });

  it('schedules it', async () => {
    const at = inHours(5).toISOString();
    expect(await save({ schedule: { when: 'LATER', at } })).toMatchObject({ state: 'SCHEDULED', scheduled_at: at });
    expect(send).not.toHaveBeenCalled();
  });

  it('holds an editor’s for a reviewer, whatever was asked for', async () => {
    const saved = await save({ schedule: { when: 'NOW' }, needs_approval: false }, EDITOR);
    expect(saved).toMatchObject({ state: 'SCHEDULED', hold_reason: 'APPROVAL' });
    expect((await postsIn(saved.id)).map((post) => post.status)).toEqual(['PENDING_APPROVAL']);
    expect(await MarketingRunModel.findOne({ 'links.campaign_id': saved.id }).lean()).toMatchObject({ status: 'AWAITING_APPROVAL', actor: { kind: 'USER', id: EDITOR.id } });
    expect(send).not.toHaveBeenCalled();
  });

  it('saves nothing when its time cannot be', async () => {
    for (const [at, message] of [[null, 'Pick when to send it'], [inHours(-1).toISOString(), 'That time has passed']] as const) {
      const said = await refusal(save({ schedule: { when: 'LATER', at } }));
      expect(said.message).toContain(message);
      expect(said.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'schedule' });
    }
    expect(await MarketingSocialCampaignModel.countDocuments()).toBe(0);
  });

  it('keeps what was written when it cannot go out, and names it so it is not written twice', async () => {
    const said = await refusal(save({ posts: [{ text: 'No picture' }], schedule: { when: 'NOW' } }));
    expect(said.message).toContain('Instagram needs image or video media');
    const { campaign_id } = said.extensions as { campaign_id: string };
    expect(said.extensions.code).toBe('BAD_USER_INPUT');
    expect(await stored(campaign_id)).toMatchObject({ status: 'DRAFT', name: 'Diwali dogs' });

    const changed = await save({ id: campaign_id, schedule: { when: 'NOW' } });
    expect(changed).toMatchObject({ id: campaign_id, state: 'SENDING' });
    expect(await MarketingSocialCampaignModel.countDocuments()).toBe(1);
  });

  it('is not blamed for a failure of ours', async () => {
    jest.spyOn(service, 'launchSocialCampaign').mockRejectedValueOnce(new Error('the database went away'));
    const work = Mutation.saveSocialCampaign(null, { input: input({ schedule: { when: 'NOW' } }) as never }, makeContext(MANAGER));
    const error = await work.then(() => null, (error_: unknown) => error_);
    expect(error).toEqual(new Error('the database went away'));
    expect(error).not.toBeInstanceOf(GraphQLError);
  });

  it('says which field is wrong', async () => {
    expect((await refusal(save({ name: 'Hi' }))).extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'name' });
    const other = await connected('FACEBOOK');
    expect((await refusal(save({ account_ids: [other] }))).extensions).toMatchObject({ field: 'account_ids' });
  });

  it('is of the six networks only', async () => {
    expect((await refusal(save({ channel: 'EMAIL' }))).extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'channel' });
  });
});

describe('what is done to one, through the calls every campaign has', () => {
  const ACT = (name: string, more = '') => `mutation ($channel: CampaignChannel!, $id: ID!${more ? ', $schedule: CampaignScheduleInput!' : ''}) { ${name}(channel: $channel, id: $id${more}) { id state hold_reason actions } }`;
  const act = async (name: string, id: string, schedule?: Record<string, unknown>, who = MANAGER) => {
    const answer = await ask<Record<string, { state: string; hold_reason: string; actions: string[] }>>(ACT(name, schedule ? ', schedule: $schedule' : ''), { channel: 'INSTAGRAM', id, ...(schedule ? { schedule } : {}) }, who);
    return answer[name];
  };

  it('launches and calls off', async () => {
    const { id } = await save();
    expect(await act('launchCampaign', id, { when: 'LATER', at: inHours(3).toISOString() })).toMatchObject({ state: 'SCHEDULED' });
    expect(await act('cancelCampaign', id)).toMatchObject({ state: 'CANCELLED', actions: ['DUPLICATE', 'DELETE'] });
    expect((await postsIn(id)).map((post) => post.status)).toEqual(['DRAFT']);
    expect((await refusal(act('launchCampaign', id, { when: 'NOW' }))).message).toBe('That cannot be done with this campaign as it stands');
  });

  it('holds a manager’s campaign for a reviewer when it is an editor who launches it', async () => {
    const { id } = await save();
    expect(await act('launchCampaign', id, { when: 'NOW' }, EDITOR)).toMatchObject({ state: 'SCHEDULED', hold_reason: 'APPROVAL' });
    expect(send).not.toHaveBeenCalled();
    // It waits for that yes whoever launches it again, until a manager saves it without asking for one.
    expect(await act('launchCampaign', id, { when: 'NOW' })).toMatchObject({ state: 'SCHEDULED', hold_reason: 'APPROVAL' });
    const [post] = await postsIn(id);
    expect(await save({ id, posts: [{ id: String(post._id), text: 'One', media: [IMAGE] }], schedule: { when: 'NOW' } })).toMatchObject({ state: 'SENDING', hold_reason: '' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(await MarketingRunModel.distinct('status', { 'links.campaign_id': id })).toEqual(['CANCELLED']);
  });

  it('tries again what failed', async () => {
    const { id } = await save({ schedule: { when: 'NOW' } });
    const [post] = await postsIn(id);
    await publish(post._id, [account]);
    await ask('mutation ($id: ID!) { refreshSocialCampaignInsights(id: $id) { id } }', { id });
    expect(await stored(id)).toMatchObject({ status: 'FAILED', error: 'The network refused it' });
    expect(await act('retryCampaign', id)).toMatchObject({ state: 'SENDING' });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('deletes one nobody saw, and keeps one that went out', async () => {
    const { id } = await save();
    expect(await ask('mutation ($id: ID!) { deleteCampaign(channel: INSTAGRAM, id: $id) }', { id })).toEqual({ deleteCampaign: true });
    const out = await campaignOf({ status: 'SENT', published: [published()] });
    expect((await refusal(ask('mutation ($id: ID!) { deleteCampaign(channel: INSTAGRAM, id: $id) }', { id: out.campaign_id }))).message).toContain('A campaign that went out is kept');
  });
});

describe('a campaign’s own page', () => {
  it('has what it holds, and its posts as Publishing has them', async () => {
    const at = inHours(5).toISOString();
    const { id } = await save({ goal: '50 bookings', posts: [{ text: 'One', media: [IMAGE], collaborators: ['duncit.pune'], first_comment: 'First!', scheduled_at: at }] });
    const { campaignDetail } = await ask<{ campaignDetail: unknown }>(
      `query ($id: ID!) { campaignDetail(channel: INSTAGRAM, id: $id) {
        campaign { id state }
        audience { name }
        timeline_unit
        timeline { at opened clicked delivered }
        where { devices { label count } platforms { label count } }
        heatmap { weekday hour count }
        links { index url kind clicks people last_at }
        social { goal account_ids needs_approval insights_at plan { post_id scheduled_at } posts { id text status campaign_id post_type first_comment collaborators media { url type } targets { account_id account_name platform status } } }
      } }`,
      { id }
    );
    const [post] = await postsIn(id);
    expect(campaignDetail).toEqual({
      campaign: { id, state: 'DRAFT' },
      audience: null,
      timeline_unit: 'HOUR',
      timeline: [],
      where: { devices: [], platforms: [] },
      heatmap: [],
      links: [],
      social: {
        goal: '50 bookings',
        account_ids: [account],
        needs_approval: false,
        insights_at: null,
        plan: [{ post_id: String(post._id), scheduled_at: at }],
        posts: [
          {
            id: String(post._id),
            text: 'One',
            status: 'DRAFT',
            campaign_id: id,
            post_type: 'FEED',
            first_comment: 'First!',
            collaborators: ['duncit.pune'],
            media: [{ url: IMAGE.url, type: 'IMAGE' }],
            targets: [{ account_id: account, account_name: 'Duncit INSTAGRAM', platform: 'INSTAGRAM', status: 'PENDING' }],
          },
        ],
      },
    });
  });
});

type Insights = Awaited<ReturnType<typeof Query.socialCampaignInsights>>;

describe('a campaign’s insights', () => {
  const FIGURE = 'metric value gap why posts';
  const INSIGHTS = `
    id channel read_at reading next_read_at engagement_rate
    figures { ${FIGURE} }
    posts { post_id account_id account_name text media_url permalink published_at read_at last_seen_at deleted_at deletion_acknowledged_at engagement_rate figures { ${FIGURE} } }
    trend { day views reach engagement likes comments shares saves link_clicks clicks visitors followers }
    links { short_link_id url short_url label clicks people signups pod_views checkouts bookings payments revenue last_at }
    link_totals { clicks people conversions revenue read_at }
    accounts { account_id name handle avatar_url status followers followers_at_launch followers_gained figures { ${FIGURE} } days { day views reach engagement profile_visits link_clicks follows } }
    sentiment { positive neutral negative flagged pending }
  `;

  it('are read from the network when asked for, and answer for every figure', async () => {
    await EnvEntryModel.create({ name: 'X', category: 'SOCIAL_X', is_default: true, config: { client_id: 'id', client_secret: 'shh' } });
    const onX = await connected('X', { access_token: sealToken('x-access'), scopes: ['tweet.read'] });
    const link = trackedLink();
    await click(link.short_link_id, { ip_hash: 'asha' });
    const doc = await campaignOf({ channel: 'X', status: 'SENT', account_ids: [onX], accounts: [{ account_id: onX, name: 'Duncit X', followers: 1000 }], started_at: inHours(-5), links: [link], published: [published({ account_id: onX, external_id: '11', published_at: inHours(-5) })] });
    answer({ data: [{ id: '11' }] });
    answer({ data: [{ id: '11', public_metrics: { impression_count: 200, like_count: 3, reply_count: 1, retweet_count: 2, quote_count: 1, bookmark_count: 3 }, non_public_metrics: { url_link_clicks: 5, user_profile_clicks: 4 } }] });
    answer({ data: [{ id: '11', follows: 2 }] });
    const { refreshSocialCampaignInsights: read } = await ask<{ refreshSocialCampaignInsights: Insights }>(`mutation ($id: ID!) { refreshSocialCampaignInsights(id: $id) { ${INSIGHTS} } }`, { id: doc.campaign_id });
    const value = (metric: string) => read.figures.find((figure) => figure.metric === metric);
    expect(read).toMatchObject({ id: doc.campaign_id, channel: 'X', reading: false, engagement_rate: 5, link_totals: { clicks: 1, people: 1 }, links: [{ short_link_id: link.short_link_id, clicks: 1 }] });
    expect(value('VIEWS')).toMatchObject({ value: 200, gap: null, posts: 1 });
    expect(value('FOLLOWS')).toMatchObject({ value: 2 });
    expect(value('REACH')).toMatchObject({ value: null, gap: 'NOT_SUPPORTED' });
    expect(read.read_at).not.toBeNull();
    expect(read.accounts).toMatchObject([{ account_id: onX, followers: 1200, followers_at_launch: 1000, followers_gained: 200 }]);
    expect(read.posts).toMatchObject([{ account_name: 'Duncit X', engagement_rate: 5, deleted_at: null }]);
    // It was looked for first, and is there.
    expect(read.posts[0].last_seen_at).not.toBeNull();
    for (const { value: figure, gap, why } of read.figures) expect(figure === null ? gap && why.length > 20 : gap === null && why === '').toBe(true);

    const { socialCampaignInsights: kept } = await ask<{ socialCampaignInsights: Insights }>(`query ($id: ID!) { socialCampaignInsights(channel: X, id: $id) { ${INSIGHTS} } }`, { id: doc.campaign_id });
    expect(kept).toEqual(read);
    // Looking again asks nobody.
    expect(network).toHaveBeenCalledTimes(3);
  });

  it('are not found of a campaign that is not there', async () => {
    expect((await refusal(ask('query { socialCampaignInsights(channel: X, id: "nobody") { id } }'))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(ask('mutation { refreshSocialCampaignInsights(id: "nobody") { id } }'))).extensions.code).toBe('NOT_FOUND');
  });
});

describe('posts that were taken down', () => {
  const COUNTS = '{ socialCampaignDeletedPosts { channel count } }';
  const counts = async () => (await ask<{ socialCampaignDeletedPosts: unknown[] }>(COUNTS)).socialCampaignDeletedPosts;

  it('are counted by network until somebody says they have seen them, and stay marked as deleted', async () => {
    const doc = await campaignOf({ status: 'SENT', published: [published({ gone_at: NOW }), published({ gone_at: NOW }), published()] });
    await campaignOf({ channel: 'X', status: 'SENT', published: [published({ gone_at: NOW })] });
    await campaignOf({ channel: 'THREADS', status: 'SENT', published: [published()] });
    expect(await counts()).toEqual([{ channel: 'INSTAGRAM', count: 2 }, { channel: 'X', count: 1 }]);

    const { acknowledgeSocialCampaignDeletions: after } = await ask<{ acknowledgeSocialCampaignDeletions: Insights }>(
      'mutation ($id: ID!) { acknowledgeSocialCampaignDeletions(id: $id) { id posts { deleted_at deletion_acknowledged_at } } }',
      { id: doc.campaign_id }
    );
    expect(after.id).toBe(doc.campaign_id);
    expect(after.posts.map((post) => [post.deleted_at !== null, post.deletion_acknowledged_at !== null])).toEqual([[true, true], [true, true], [false, false]]);
    expect(await counts()).toEqual([{ channel: 'X', count: 1 }]);
    const kept = await stored(doc.campaign_id);
    expect(kept.published.map((post) => post.acknowledged_by)).toEqual([MANAGER.id, MANAGER.id, null]);
    const row = await ask<{ campaignsTable: { rows: { deleted_posts: number }[] } }>('{ campaignsTable(channels: [INSTAGRAM]) { rows { deleted_posts } } }');
    expect(row.campaignsTable.rows).toEqual([{ deleted_posts: 2 }]);
  });

  it('are not acknowledged of a campaign that is not there', async () => {
    expect((await refusal(ask('mutation { acknowledgeSocialCampaignDeletions(id: "nobody") { id } }'))).extensions.code).toBe('NOT_FOUND');
  });

  it('are listed on their own, and all seen at once for one network, as the sidebar menu does', async () => {
    const gone = await campaignOf({ status: 'SENT', published: [published({ gone_at: NOW }), published()] });
    await campaignOf({ status: 'SENT', published: [published()] });
    await campaignOf({ status: 'SENT', published: [published({ gone_at: NOW, acknowledged_at: NOW, acknowledged_by: 'asha' })] });
    await campaignOf({ channel: 'X', status: 'SENT', published: [published({ gone_at: NOW })] });
    const LISTED = 'query ($channels: [CampaignChannel!]) { campaignsTable(channels: $channels, deleted_only: true) { total rows { id } } }';
    const listed = async (channels: string[]) => (await ask<{ campaignsTable: { total: number; rows: { id: string }[] } }>(LISTED, { channels })).campaignsTable;
    expect(await listed(['INSTAGRAM'])).toEqual({ total: 1, rows: [{ id: gone.campaign_id }] });
    expect((await listed(['INSTAGRAM', 'EMAIL'])).total).toBe(1);

    const SEEN = 'mutation ($channel: CampaignChannel!) { acknowledgeSocialChannelDeletions(channel: $channel) }';
    const seen = await ask<{ acknowledgeSocialChannelDeletions: number }>(SEEN, { channel: 'INSTAGRAM' });
    expect(seen.acknowledgeSocialChannelDeletions).toBe(1);
    expect(await counts()).toEqual([{ channel: 'X', count: 1 }]);
    expect((await stored(gone.campaign_id)).published.map((post) => post.acknowledged_by)).toEqual([MANAGER.id, null]);
    expect(await listed(['INSTAGRAM'])).toEqual({ total: 0, rows: [] });
  });

  it('are seen only for a social network', async () => {
    const error = await refusal(ask('mutation { acknowledgeSocialChannelDeletions(channel: EMAIL) }'));
    expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'channel' });
  });
});

describe('socialCampaignNetworks', () => {
  it('answers for the six of them', async () => {
    await connected('YOUTUBE', { status: 'EXPIRED', name: 'Duncit Films' });
    const { socialCampaignNetworks } = await ask<{ socialCampaignNetworks: { channel: string; missing: unknown[] }[] }>(
      `{ socialCampaignNetworks { channel can_publish configured category accounts expired
        figures { metric available gap why } account_figures { metric available gap why } missing { gap why accounts } } }`
    );
    expect(socialCampaignNetworks.map((one) => one.channel).sort()).toEqual(['FACEBOOK', 'INSTAGRAM', 'LINKEDIN', 'THREADS', 'X', 'YOUTUBE']);
    expect(socialCampaignNetworks.find((one) => one.channel === 'YOUTUBE')).toMatchObject({ accounts: 0, expired: 1, missing: [expect.objectContaining({ gap: 'RECONNECT', accounts: ['Duncit Films'] })] });
  });
});

describe('a post of a campaign, through the composer', () => {
  it('can be added to one, and the campaign follows it', async () => {
    const doc = await campaignOf({ account_ids: [account], started_at: null });
    const { createScheduledSocialPost: post } = await ask<{ createScheduledSocialPost: { id: string; campaign_id: string; text: string } }>(
      'mutation ($input: SocialScheduledPostInput!) { createScheduledSocialPost(input: $input) { id campaign_id text } }',
      { input: { text: 'Late addition https://duncit.com/pods', media: [IMAGE], account_ids: [account], mode: 'SCHEDULE', scheduled_at: inHours(2).toISOString(), campaign_id: doc.campaign_id } }
    );
    expect(post.campaign_id).toBe(doc.campaign_id);
    expect(post.text).not.toContain('https://duncit.com/pods');
    await publish(post.id);
    await ask('mutation ($id: ID!) { refreshSocialCampaignInsights(id: $id) { id } }', { id: doc.campaign_id });
    expect(await stored(doc.campaign_id)).toMatchObject({ status: 'SENT', sent_count: 1, started_at: NOW });
  });
});
