/// <reference types="cypress" />
import { runMarker } from '@duncit/utils';
import { expectRefused, revokeRunRoles, signInRunMember, type Refusal } from '../../../support/access-steps';
import { asRole, call, expectCallsRefused, expectRead, NO_ID } from '../../../support/api-staff';
import { runAccount } from '../../../support/run-account';

/**
 * Marketing › Social Accounts and Social Calendar (crm/marketing/social):
 * SUPER_ADMIN, CITY_ADMIN, MARKETING_MANAGER (social.resolver.ts,
 * social.publish.resolver.ts ROLES), driven as CITY_ADMIN.
 *
 * Nothing is ever posted to a network or connected: no OAuth is started, no
 * real account is synced or disconnected (only an id no account has), and the
 * one post written is a DRAFT with no account at all — the scheduler only ever
 * sends SCHEDULED posts, and a draft cannot be shared now or retried (both
 * refused below). The draft is read on the calendar, edited and deleted. Two
 * more are labelled, moved and deleted together, the calendar's settings are
 * read and never saved, and no quality check reaches the AI (only a post no
 * one has is checked).
 *
 * Scenario map: Marketing › Social Accounts, Social Calendar.
 */

const PROVIDERS = call('socialProviders', `query E2eSocialProviders { socialProviders { provider configured } }`);
const ACCOUNTS = call('socialAccounts', `query E2eSocialAccounts { socialAccounts { id provider platform status name } }`);
const GUIDE = `query E2eSetupGuide($provider: SocialProvider!) { socialSetupGuide(provider: $provider) { provider callback_url permissions fields { label required secret } webhook { callback_url } } }`;
const POST_FIELDS = 'id text status scheduled_at media_url targets { account_id }';
const CREATE = `mutation E2eCreatePost($input: SocialScheduledPostInput!) { createScheduledSocialPost(input: $input) { ${POST_FIELDS} } }`;
const UPDATE = `mutation E2eUpdatePost($id: ID!, $input: SocialScheduledPostInput!) { updateScheduledSocialPost(id: $id, input: $input) { ${POST_FIELDS} } }`;
const DELETE = `mutation E2eDeletePost($id: ID!) { deleteScheduledSocialPost(id: $id) }`;
const ONE = `query E2ePost($id: ID!) { socialScheduledPost(id: $id) { id } }`;
const INSIGHTS = `query E2ePostInsights($kind: SocialCalendarKind!, $id: ID!) { socialPostInsights(kind: $kind, id: $id) { account_id read_at figures { metric value why } } }`;
const SHARE_NOW = `mutation E2eShareNow($id: ID!) { shareScheduledSocialPostNow(id: $id) { id } }`;
const RETRY = `mutation E2eRetry($id: ID!) { retryScheduledSocialPost(id: $id) { id } }`;
const DRAFTS = `query E2eDrafts { socialScheduledPosts(view: DRAFTS) { id text status } }`;
const CALENDAR = `query E2eCalendar($from: String!, $to: String!) { socialCalendar(from: $from, to: $to) { id kind status text at } }`;

const SETTINGS = `query E2eCalendarSettings { socialCalendarSettings { quality_parameters quality_parameter_library quality_min_score labels posting_times { weekday time platform } weekly_goals { platform posts } } }`;
const SAVE_SETTINGS = `mutation E2eSaveCalendarSettings($input: SocialCalendarSettingsInput!) { saveSocialCalendarSettings(input: $input) { quality_min_score } }`;
const BULK_FIELDS = 'done failed results { id ok message }';
const BULK_DELETE = `mutation E2eBulkDelete($posts: [SocialCalendarRefInput!]!, $from_networks: Boolean) { deleteSocialCalendarPosts(posts: $posts, from_networks: $from_networks) { ${BULK_FIELDS} } }`;
const RESCHEDULE = `mutation E2eReschedule($ids: [ID!]!, $scheduled_at: String, $shift_minutes: Int) { rescheduleSocialPosts(ids: $ids, scheduled_at: $scheduled_at, shift_minutes: $shift_minutes) { ${BULK_FIELDS} } }`;
const TO_DRAFTS = `mutation E2eToDrafts($ids: [ID!]!) { moveSocialPostsToDrafts(ids: $ids) { ${BULK_FIELDS} } }`;
const LABEL = `mutation E2eLabel($ids: [ID!]!, $add: [String!], $remove: [String!]) { labelSocialPosts(ids: $ids, add: $add, remove: $remove) { ${BULK_FIELDS} } }`;
const CHECK_QUALITY = `mutation E2eCheckQuality($posts: [SocialCalendarRefInput!]!) { checkSocialPostsQuality(posts: $posts) { id message quality { score } } }`;
const REPORT = `query E2eQualityReport($from: String!, $to: String!) { socialQualityReport(from: $from, to: $to) { min_score posts checked average_score to_check { kind id } } }`;
const FREE_TIMES = `query E2eFreeTimes($count: Int) { socialNextFreeTimes(count: $count) }`;
const GOALS = call('socialWeeklyGoals', `query E2eGoals { socialWeeklyGoals { platform goal published planned } }`);

interface Bulk {
  done: number;
  failed: number;
  results: Array<{ id: string; ok: boolean; message: string | null }>;
}

const bad = (message: string): Refusal => ({ code: 'BAD_USER_INPUT', message });
const DAY = 24 * 60 * 60 * 1000;

describe('API · Social accounts and calendar: read the networks, keep a draft that never posts', { testIsolation: false }, () => {
  const text = (): string => `${runMarker(runAccount().stamp, 'mweb')} draft post`;
  let memberToken = '';
  const at = new Date(Date.now() + 30 * DAY);
  at.setUTCHours(10, 0, 0, 0);
  const draft = (overrides: Record<string, unknown> = {}) => ({
    text: text(),
    account_ids: [],
    mode: 'DRAFT',
    scheduled_at: at.toISOString(),
    ...overrides,
  });

  before(() => {
    signInRunMember().then((token) => {
      memberToken = token;
    });
  });

  after(() => {
    asRole('CITY_ADMIN', (token) =>
      cy.gql<{ socialScheduledPosts: Array<{ id: string; text: string }> }>(DRAFTS, {}, { token }).then(({ socialScheduledPosts }) =>
        socialScheduledPosts
          .filter((post) => post.text.includes(runAccount().stamp))
          .forEach((post) => cy.gql(DELETE, { id: post.id }, { token })),
      ),
    );
    revokeRunRoles(['CITY_ADMIN', 'ZONAL_ADMIN']);
  });

  it('MSO-01 CITY_ADMIN reads which networks Tech has set up and the connected accounts; an unknown account cannot be synced or disconnected', () => {
    asRole('CITY_ADMIN', (token) => {
      expectRead<Array<{ provider: string; configured: boolean }>>(token, PROVIDERS).then((providers) => {
        expect(providers.map((p) => p.provider).sort(), 'one row per network').to.deep.equal(['FACEBOOK', 'INSTAGRAM', 'LINKEDIN', 'THREADS', 'X', 'YOUTUBE']);
        providers.forEach((p) => expect(p.configured, `${p.provider} configured`).to.be.a('boolean'));
      });
      expectRead<Array<{ id: string }>>(token, ACCOUNTS).then((accounts) => expect(accounts).to.be.an('array'));
      const missing: Refusal = { code: 'NOT_FOUND', message: 'Social account not found' };
      cy.gqlRaw(`mutation E2eSync($id: ID!) { syncSocialAccount(id: $id) { id } }`, { id: NO_ID }, { token }).then((body) =>
        expectRefused('syncSocialAccount', body, missing),
      );
      cy.gqlRaw(`mutation E2eDisconnect($id: ID!) { disconnectSocialAccount(id: $id) }`, { id: NO_ID }, { token }).then((body) =>
        expectRefused('disconnectSocialAccount', body, missing),
      );
    });
  });

  it('MSO-02 a post is refused without an account to schedule to, with a gone account, or with media from outside Duncit', () => {
    asRole('CITY_ADMIN', (token) => {
      cy.gqlRaw(CREATE, { input: draft({ mode: 'SCHEDULE' }) }, { token }).then((body) =>
        expectRefused('createScheduledSocialPost', body, bad('Pick at least one account to post to.')),
      );
      cy.gqlRaw(CREATE, { input: draft({ account_ids: [NO_ID] }) }, { token }).then((body) =>
        expectRefused('createScheduledSocialPost', body, bad('One of the chosen accounts is no longer connected.')),
      );
      cy.gqlRaw(CREATE, { input: draft({ media_url: 'https://example.com/e2e.jpg', media_type: 'IMAGE' }) }, { token }).then((body) =>
        expectRefused(
          'createScheduledSocialPost',
          body,
          bad('Pick the image or video with the media picker — only Duncit’s own media can be posted.'),
        ),
      );
      cy.gqlRaw(CREATE, { input: draft({ scheduled_at: 'not a date' }) }, { token }).then((body) =>
        expectRefused('createScheduledSocialPost', body, bad('That date and time could not be read.')),
      );
      cy.gqlRaw(CALENDAR, { from: at.toISOString(), to: new Date(at.getTime() - DAY).toISOString() }, { token }).then((body) =>
        expectRefused('socialCalendar', body, bad('That date range could not be read.')),
      );
    });
  });

  it('MSO-03 a dated draft sits on the calendar, edits in place, cannot be shared now or retried, and deletes', () => {
    asRole('CITY_ADMIN', (token) => {
      cy.gql<{ createScheduledSocialPost: { id: string; status: string; scheduled_at: string; targets: unknown[] } }>(
        CREATE,
        { input: draft() },
        { token },
      ).then(({ createScheduledSocialPost: post }) => {
        expect(post.status).to.equal('DRAFT');
        expect(post.scheduled_at).to.equal(at.toISOString());
        expect(post.targets, 'no network to post to').to.be.empty;
        const range = { from: new Date(at.getTime() - DAY).toISOString(), to: new Date(at.getTime() + DAY).toISOString() };
        cy.gql<{ socialCalendar: Array<{ id: string; kind: string; status: string; at: string }> }>(CALENDAR, range, { token }).then(
          ({ socialCalendar }) => {
            const item = socialCalendar.find((entry) => entry.id === post.id);
            expect(item, 'on its date').to.deep.include({ kind: 'PLANNED', status: 'DRAFT', at: at.toISOString() });
          },
        );
        cy.gql<{ updateScheduledSocialPost: { text: string; scheduled_at: string; status: string } }>(
          UPDATE,
          { id: post.id, input: draft({ text: `${text()} edited` }) },
          { token },
        ).then(({ updateScheduledSocialPost }) => {
          expect(updateScheduledSocialPost.text).to.equal(`${text()} edited`);
          expect(updateScheduledSocialPost.scheduled_at, 'same time').to.equal(at.toISOString());
          expect(updateScheduledSocialPost.status).to.equal('DRAFT');
        });
        // Nothing is out, so there is nothing to be told of it and no network is asked.
        cy.gql<{ socialPostInsights: unknown[] }>(INSIGHTS, { kind: 'PLANNED', id: post.id }, { token }).its('socialPostInsights').should('be.empty');
        cy.gqlRaw(SHARE_NOW, { id: post.id }, { token }).then((body) =>
          expectRefused('shareScheduledSocialPostNow', body, bad('Only a scheduled post can be shared now.')),
        );
        cy.gqlRaw(RETRY, { id: post.id }, { token }).then((body) =>
          expectRefused('retryScheduledSocialPost', body, bad('Only a post that failed somewhere can be retried.')),
        );
        cy.gql<{ deleteScheduledSocialPost: boolean }>(DELETE, { id: post.id }, { token }).its('deleteScheduledSocialPost').should('equal', true);
        cy.gqlRaw(ONE, { id: post.id }, { token }).then((body) =>
          expectRefused('socialScheduledPost', body, { code: 'NOT_FOUND', message: 'Post not found' }),
        );
        cy.gqlRaw(INSIGHTS, { kind: 'PLANNED', id: post.id }, { token }).then((body) =>
          expectRefused('socialPostInsights', body, { code: 'NOT_FOUND', message: 'Post not found' }),
        );
      });
    });
  });

  it('MSO-04 a member and ZONAL_ADMIN cannot read the social accounts or the calendar, nor write a post', () => {
    const calls = [
      PROVIDERS,
      ACCOUNTS,
      call('socialScheduledPosts', DRAFTS),
      call('socialPostInsights', INSIGHTS, { kind: 'PUBLISHED', id: NO_ID }),
      call('createScheduledSocialPost', CREATE, { input: draft() }),
      call('socialSetupGuide', GUIDE, { provider: 'THREADS' }),
      call('disconnectSocialAccount', `mutation E2eRefusedDisconnect($id: ID!) { disconnectSocialAccount(id: $id) }`, { id: NO_ID }),
    ];
    expectCallsRefused(memberToken, calls);
    asRole('ZONAL_ADMIN', (token) => expectCallsRefused(token, calls));
  });

  it('MSO-06 the calendar settings read with ready-made quality parameters, and a wrong one is refused without saving', () => {
    asRole('CITY_ADMIN', (token) => {
      interface Settings {
        quality_parameters: string[];
        quality_parameter_library: string[];
        quality_min_score: number;
      }
      cy.gql<{ socialCalendarSettings: Settings }>(SETTINGS, {}, { token }).then(({ socialCalendarSettings: before }) => {
        expect(before.quality_parameters, 'something to judge by').to.not.be.empty;
        expect(before.quality_parameter_library, 'ready-made').to.not.be.empty;
        cy.gqlRaw(SAVE_SETTINGS, { input: { quality_parameters: [] } }, { token }).then((body) =>
          expectRefused('saveSocialCalendarSettings', body, bad('quality_parameters: keep at least one parameter')),
        );
        cy.gqlRaw(SAVE_SETTINGS, { input: { posting_times: [{ weekday: 1, time: '25:00' }] } }, { token }).then((body) =>
          expectRefused('saveSocialCalendarSettings', body, bad('posting_times.0.time: use HH:mm')),
        );
        cy.gql<{ socialCalendarSettings: Settings }>(SETTINGS, {}, { token }).then(({ socialCalendarSettings: after }) =>
          expect(after.quality_parameters, 'unchanged').to.deep.equal(before.quality_parameters),
        );
      });
      cy.gql<{ socialNextFreeTimes: string[] }>(FREE_TIMES, { count: 3 }, { token }).then(({ socialNextFreeTimes }) => {
        expect(socialNextFreeTimes.length).to.be.at.most(3);
        socialNextFreeTimes.forEach((time) => expect(Date.parse(time), 'ahead').to.be.greaterThan(Date.now()));
      });
      expectRead<unknown[]>(token, GOALS).then((goals) => expect(goals).to.be.an('array'));
    });
  });

  it('MSO-07 two drafts are labelled, moved and deleted together, each answering for itself', () => {
    asRole('CITY_ADMIN', (token) => {
      const make = () => cy.gql<{ createScheduledSocialPost: { id: string } }>(CREATE, { input: draft() }, { token }).then(({ createScheduledSocialPost }) => createScheduledSocialPost.id);
      make().then((first) =>
        make().then((second) => {
          const ids = [first, second];
          cy.gql<{ labelSocialPosts: Bulk }>(LABEL, { ids, add: ['E2E'] }, { token }).its('labelSocialPosts.done').should('equal', 2);
          cy.gqlRaw(LABEL, { ids }, { token }).then((body) => expectRefused('labelSocialPosts', body, bad('Pick a label to add or to take off.')));
          cy.gql<{ rescheduleSocialPosts: Bulk }>(RESCHEDULE, { ids, shift_minutes: 60 }, { token }).its('rescheduleSocialPosts.done').should('equal', 2);
          const range = { from: new Date(at.getTime() - DAY).toISOString(), to: new Date(at.getTime() + DAY).toISOString() };
          cy.gql<{ socialCalendar: Array<{ id: string; at: string }> }>(CALENDAR, range, { token }).then(({ socialCalendar }) => {
            const moved = socialCalendar.filter((entry) => ids.includes(entry.id));
            expect(moved.map((entry) => entry.at), 'an hour later').to.deep.equal(ids.map(() => new Date(at.getTime() + 60 * 60 * 1000).toISOString()));
          });
          cy.gql<{ rescheduleSocialPosts: Bulk }>(RESCHEDULE, { ids: [first], scheduled_at: new Date(Date.now() - DAY).toISOString() }, { token }).then(({ rescheduleSocialPosts }) =>
            expect(rescheduleSocialPosts.results[0].message).to.equal('Pick a time in the future for this post.'),
          );
          cy.gql<{ moveSocialPostsToDrafts: Bulk }>(TO_DRAFTS, { ids: [first] }, { token }).then(({ moveSocialPostsToDrafts }) =>
            expect(moveSocialPostsToDrafts.results[0].message).to.equal('This post is not waiting to go out.'),
          );
          cy.gql<{ checkSocialPostsQuality: Array<{ message: string | null }> }>(CHECK_QUALITY, { posts: [{ kind: 'PLANNED', id: NO_ID }] }, { token }).then(({ checkSocialPostsQuality }) =>
            expect(checkSocialPostsQuality[0].message).to.equal('This post is no longer there.'),
          );
          cy.gql<{ socialQualityReport: { posts: number; to_check: Array<{ id: string }> } }>(REPORT, range, { token }).then(({ socialQualityReport }) =>
            expect(socialQualityReport.to_check.map((entry) => entry.id), 'not checked yet').to.include.members(ids),
          );
          const posts = [...ids, NO_ID].map((id) => ({ kind: 'PLANNED', id }));
          cy.gql<{ deleteSocialCalendarPosts: Bulk }>(BULK_DELETE, { posts }, { token }).then(({ deleteSocialCalendarPosts }) => {
            expect(deleteSocialCalendarPosts).to.deep.include({ done: 2, failed: 1 });
            expect(deleteSocialCalendarPosts.results[2].message).to.equal('This post is no longer there.');
          });
          cy.gqlRaw(ONE, { id: first }, { token }).then((body) => expectRefused('socialScheduledPost', body, { code: 'NOT_FOUND', message: 'Post not found' }));
        }),
      );
    });
  });

  it('MSO-08 a member and ZONAL_ADMIN cannot read or change the calendar settings, nor change posts in bulk', () => {
    const calls = [
      call('socialCalendarSettings', SETTINGS),
      GOALS,
      call('saveSocialCalendarSettings', SAVE_SETTINGS, { input: { quality_min_score: 1 } }),
      call('deleteSocialCalendarPosts', BULK_DELETE, { posts: [{ kind: 'PLANNED', id: NO_ID }], from_networks: true }),
      call('rescheduleSocialPosts', RESCHEDULE, { ids: [NO_ID], shift_minutes: 1 }),
      call('checkSocialPostsQuality', CHECK_QUALITY, { posts: [{ kind: 'PLANNED', id: NO_ID }] }),
    ];
    expectCallsRefused(memberToken, calls);
    asRole('ZONAL_ADMIN', (token) => expectCallsRefused(token, calls));
  });

  it('MSO-05 CITY_ADMIN reads each network setup guide: its callback, permissions and form fields, with a webhook for Meta only', () => {
    interface Guide {
      provider: string;
      callback_url: string;
      permissions: string[];
      fields: Array<{ label: string; required: boolean; secret: boolean }>;
      webhook: { callback_url: string } | null;
    }
    asRole('CITY_ADMIN', (token) => {
      ['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'].forEach((provider) => {
        expectRead<Guide>(token, call('socialSetupGuide', GUIDE, { provider })).then((guide) => {
          expect(guide.provider).to.equal(provider);
          expect(guide.callback_url, 'callback').to.match(/^https?:\/\/.+\/social\/callback$/);
          expect(guide.permissions, `${provider} permissions`).to.not.be.empty;
          expect(guide.fields.filter((field) => field.required), 'the id and the secret').to.have.length(2);
          expect(!!guide.webhook, `${provider} webhook`).to.equal(['INSTAGRAM', 'FACEBOOK'].includes(provider));
        });
      });
    });
  });
});
