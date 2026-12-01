import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import {
  CAMPAIGN_AUDIENCE_KINDS,
  CAMPAIGN_CHANNELS,
  CAMPAIGN_DEVICES,
  CAMPAIGN_PERSON_TYPES,
  CAMPAIGN_RECIPIENT_STATUSES,
  CAMPAIGN_SKIP_REASONS,
  CAMPAIGN_STATES,
  type CampaignDevice,
  type CampaignSkipReason,
} from '@duncit/utils';
import {
  APP_CHANNELS,
  CHANNEL_PATH,
  SOCIAL_CHANNELS,
  campaignPath,
  channelColor,
  editCampaignPath,
  isAppChannel,
  isSocialChannel,
  mayApprovePosts,
  mayEditCampaignSettings,
  mayUseChannel,
  newCampaignPath,
} from '../../src/pages/campaigns/channels';
import {
  actionLabel,
  audienceKindLabel,
  channelLabel,
  channelSummary,
  channelTitle,
  deviceLabel,
  linkKindLabel,
  listKindLabel,
  personLabel,
  recipientFilterLabel,
  skipReasonLabel,
  stateLabel,
  statusLabel,
} from '../../src/pages/campaigns/labels';
import { heatGrid, HOURS, hourText, WEEKDAYS } from '../../src/pages/campaigns/charts/heat';
import { fillTimeline, pointLabel } from '../../src/pages/campaigns/charts/timeline';
import { messageTiles, postTiles } from '../../src/pages/campaigns/dashboard/figure-tiles';
import { joined, postsToShow } from '../../src/pages/campaigns/dashboard/halves';
import { campaignLines } from '../../src/pages/campaigns/dashboard/list-lines';
import { funnelStages } from '../../src/pages/campaigns/detail/CampaignFunnel';
import { countOf, recipientFilters } from '../../src/pages/campaigns/detail/recipients/which';
import { audienceText } from '../../src/pages/campaigns/list/campaign-columns';
import { changeOf, clickRate, openRate, rateOf, useCampaignNumbers, type CampaignNumbers } from '../../src/pages/campaigns/rates';
import { hasWizard, screensOf } from '../../src/pages/campaigns/registry';
import { confirmOf } from '../../src/pages/campaigns/shared/action-copy';
import { offeredActions } from '../../src/pages/campaigns/shared/useCampaignActions';
import { dayWindow, momentAt, wallClock } from '../../src/pages/campaigns/time';
import { audienceOptions, fromChoice, isKept, NO_AUDIENCE, optionOf, toAudienceInput } from '../../src/pages/campaigns/wizard/audience/audience';
import { checkSentence, problemText } from '../../src/pages/campaigns/wizard/audience/check-copy';
import { optionDetail, optionGroup, optionName } from '../../src/pages/campaigns/wizard/audience/option-copy';
import { scheduleProblem, toScheduleInput } from '../../src/pages/campaigns/wizard/schema';
import type { CampaignAction, CampaignRecipientFilter } from '../../src/pages/campaigns/queries';
import { createDateFormatter } from '../../../../packages/datetime/src';
import { CAMPAIGN_LISTS, makeCampaign, makeCampaignDashboard, makeCampaignStats, makeFigures, makePostCampaign, makePostsDashboard } from '../mocks';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const format = createDateFormatter({ timeZoneAware: true, timeZone: 'Asia/Kolkata', timeFormat: 'HH:mm', dateFormat: 'd MMM yyyy' });

const numbers = (): CampaignNumbers => renderHook(() => useCampaignNumbers()).result.current;

/** A key the catalogue does not have is answered as it is. */
const isWords = (text: string) => text !== '' && !text.includes('marketing.') && !text.includes('campaignHistory.');

describe('channels', () => {
  it('are each at their own address, with one campaign and the wizard below it', () => {
    expect(new Set(Object.values(CHANNEL_PATH)).size).toBe(CAMPAIGN_CHANNELS.length);
    expect(CHANNEL_PATH.POPUP).toBe('/campaigns/app/popups');
    expect(CHANNEL_PATH.X).toBe('/campaigns/social/x');
    expect(campaignPath('EMAIL', 'c1')).toBe('/campaigns/email/c1');
    expect(editCampaignPath('WHATSAPP', 'c1')).toBe('/campaigns/whatsapp/c1/edit');
    expect(newCampaignPath('EMAIL')).toBe('/campaigns/email/new');
    expect(newCampaignPath('EMAIL', 'a/b')).toBe('/campaigns/email/new?from=a%2Fb');
  });

  it('are told apart by what they go to', () => {
    expect(CAMPAIGN_CHANNELS.filter(isAppChannel)).toEqual([...APP_CHANNELS]);
    expect(CAMPAIGN_CHANNELS.filter(isSocialChannel)).toEqual([...SOCIAL_CHANNELS]);
    expect(CAMPAIGN_CHANNELS.map(channelColor)).toEqual(['primary', 'success', 'info', 'info', 'info', ...SOCIAL_CHANNELS.map(() => 'secondary')]);
  });

  it.each([
    ['SUPER_ADMIN', [true, true, true, true]],
    ['CITY_ADMIN', [true, true, true, true]],
    ['MARKETING_MANAGER', [true, true, true, true]],
    ['COMMUNICATIONS_MANAGER', [false, true, false, false]],
    ['MARKETING_EDITOR', [false, false, false, true]],
    ['SUPPORT_USER', [false, false, false, false]],
  ])('%s works with the channels the server lets it', (role, [email, whatsapp, popup, social]) => {
    expect(mayUseChannel([role], 'EMAIL')).toBe(email);
    expect(mayUseChannel([role], 'WHATSAPP')).toBe(whatsapp);
    expect(mayUseChannel([role], 'POPUP')).toBe(popup);
    expect(mayUseChannel([role], 'X')).toBe(social);
  });

  it('are nobody’s before it is known who is signed in', () => {
    expect(mayUseChannel(undefined, 'EMAIL')).toBe(false);
    expect(mayEditCampaignSettings(null)).toBe(false);
  });

  it.each([
    ['change how campaigns run', mayEditCampaignSettings],
    ['say yes to posts', mayApprovePosts],
  ] as const)('let a manager %s, and nobody else', (_what, may) => {
    expect(may(['MARKETING_MANAGER'])).toBe(true);
    expect(may(['USER', 'SUPER_ADMIN'])).toBe(true);
    expect(may(['CITY_ADMIN', 'MARKETING_EDITOR'])).toBe(false);
  });
});

describe('the words of a campaign', () => {
  const ACTIONS: CampaignAction[] = ['EDIT', 'LAUNCH', 'PAUSE', 'RESUME', 'CANCEL', 'RETRY', 'END', 'DELETE', 'DUPLICATE'];
  const FILTERS: CampaignRecipientFilter[] = ['ALL', 'PENDING', 'SENT', 'DELIVERED', 'OPENED', 'NOT_OPENED', 'CLICKED', 'NOT_CLICKED', 'REPLIED', 'UNSUBSCRIBED', 'DISMISSED', 'CONVERTED', 'SKIPPED', 'FAILED'];

  it('are there for every code the server answers', () => {
    const words = [
      ...CAMPAIGN_CHANNELS.flatMap((channel) => [channelLabel(t, channel), channelTitle(t, channel), channelSummary(t, channel)]),
      ...CAMPAIGN_STATES.map((state) => stateLabel(t, state)),
      ...CAMPAIGN_AUDIENCE_KINDS.map((kind) => audienceKindLabel(t, kind)),
      ...CAMPAIGN_SKIP_REASONS.map((reason) => skipReasonLabel(t, reason)),
      ...CAMPAIGN_DEVICES.map((device) => deviceLabel(t, device)),
      ...CAMPAIGN_PERSON_TYPES.map((type) => personLabel(t, type)),
      ...CAMPAIGN_RECIPIENT_STATUSES.map((status) => statusLabel(t, status)),
      ...ACTIONS.map((action) => actionLabel(t, action)),
      ...FILTERS.map((which) => recipientFilterLabel(t, which)),
      ...['LINK', 'CTA', 'UNSUBSCRIBE', 'BUTTON', 'TEXT'].map((kind) => linkKindLabel(t, kind)),
    ];
    expect(words.filter((text) => !isWords(text))).toEqual([]);
  });

  it('name the network a post is for', () => {
    expect(channelSummary(t, 'THREADS')).toBe('Posts on Threads, with how each one did.');
    expect(channelTitle(t, 'EMAIL')).toBe('Emails Campaign');
  });

  it('say which kind of list it is', () => {
    expect(listKindLabel(t, 'CRM')).toBe('CRM Audience');
    expect(listKindLabel(t, 'IN_APP')).toBe('In-App Audience');
  });

  it('show a code this build has not heard of as it came', () => {
    expect(skipReasonLabel(t, 'ON_HOLIDAY' as CampaignSkipReason)).toBe('ON_HOLIDAY');
    expect(deviceLabel(t, 'WATCH' as CampaignDevice)).toBe('WATCH');
    expect(linkKindLabel(t, 'QR')).toBe('QR');
  });

  it('say who a campaign goes to, by the list’s name when it had one', () => {
    const { audience } = makeCampaign();
    expect(audienceText(t, audience)).toEqual({ main: 'Pune regulars', under: 'In-App Audience' });
    expect(audienceText(t, { ...audience, list_kind: null })).toEqual({ main: 'Pune regulars', under: audienceKindLabel(t, 'LIST') });
    expect(audienceText(t, { ...audience, kind: 'ALL_USERS', name: '' })).toEqual({ main: audienceKindLabel(t, 'ALL_USERS'), under: '' });
  });
});

describe('rates', () => {
  it('are a part of a whole, and nothing of nothing', () => {
    expect(rateOf(1, 4)).toBe(0.25);
    expect(rateOf(3, 0)).toBeNull();
  });

  it('compare with what came before, and say nothing when nothing did', () => {
    expect(changeOf(150, 100)).toBe(0.5);
    expect(changeOf(5, 0)).toBeNull();
  });

  it('of a message are of whoever it was delivered to', () => {
    expect(openRate(makeCampaign())).toBe(0.5);
    expect(clickRate(makeCampaign())).toBeCloseTo(0.1);
    expect(openRate(makeCampaign({ stats: makeCampaignStats({ delivered: 0 }) }))).toBeNull();
  });

  it('of a post are of whoever it reached, which is not a share of anything itself', () => {
    expect(openRate(makePostCampaign())).toBeNull();
    expect(clickRate(makePostCampaign())).toBeCloseTo(0.025);
  });

  it('are written the way the reader writes numbers', () => {
    const { count, percent, money } = numbers();
    expect(count(1284)).toBe('1,284');
    expect(percent(0.4236)).toBe('42.4%');
    expect(percent(null)).toBe('—');
    expect(money(5499.5, '₹')).toBe('₹5,499.50');
  });
});

describe('the headline tiles', () => {
  const tileOf = (withCost: boolean, over = {}) => messageTiles(t, numbers(), { ...makeCampaignDashboard(), ...over }, withCost);

  it('compare each figure with the window before', () => {
    const tiles = tileOf(false);
    const hint = (key: string) => tiles.find((tile) => tile.key === key)?.hint;
    expect(hint('campaigns')).toBe('Up 100%');
    expect(hint('sent')).toBe('Down 10%');
    expect(hint('failed')).toBe('No change');
    expect(hint('unsubscribed')).toBe('Nothing before to compare with');
  });

  it('show rates as shares and money in its own symbol', () => {
    const tiles = tileOf(true, { currency: '$', totals: makeFigures({ revenue: 12.5, cost: 3 }) });
    const value = (key: string) => tiles.find((tile) => tile.key === key)?.value;
    expect(value('open_rate')).toBe('50%');
    expect(value('revenue')).toBe('$12.50');
    expect(value('cost')).toBe('$3.00');
  });

  it('leave the cost out where nothing costs anything', () => {
    expect(tileOf(false).map((tile) => tile.key)).not.toContain('cost');
  });

  it('of posts count what is out and whom it reached, and nothing a message does', () => {
    const totals = makeFigures({ campaigns: 2, sent: 6, opened: 12400, clicked: 310, replied: 25, failed: 1, conversions: 12, revenue: 5988 });
    const previous = makeFigures({ campaigns: 1, sent: 3, opened: 6200, clicked: 310, replied: 0, failed: 1 });
    expect(postTiles(t, numbers(), { currency: '₹', totals, previous }).map(({ key, label, value, hint }) => [key, label, value, hint])).toEqual([
      ['campaigns', 'Campaigns', '2', 'Up 100%'],
      ['sent', 'Posts out', '6', 'Up 100%'],
      ['opened', 'Reached', '12,400', 'Up 100%'],
      ['clicked', 'Link clicks', '310', 'No change'],
      ['click_rate', 'Clicked', '2.5%', 'Down 50%'],
      ['replied', 'Comments', '25', 'Nothing before to compare with'],
      ['failed', 'Failed', '1', 'No change'],
      ['conversions', 'Conversions', '12', 'Up 9.1%'],
      ['revenue', 'Revenue', '₹5,988.00', 'Up 8.9%'],
    ]);
  });

  it('of posts nobody saw have no share to show', () => {
    const { totals, previous } = makePostsDashboard();
    const rate = postTiles(t, numbers(), { currency: '₹', totals, previous }).find((tile) => tile.key === 'click_rate');
    expect(rate).toMatchObject({ value: '—', hint: 'Nothing before to compare with' });
  });
});

describe('the two halves of the dashboard', () => {
  const message = (id: string, over: Parameters<typeof makeCampaignStats>[0] = {}) => makeCampaign({ id, stats: makeCampaignStats(over) });
  const post = (id: string, over: Parameters<typeof makeCampaignStats>[0] = {}) => makePostCampaign({ id, stats: makeCampaignStats(over) });
  const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

  it('rank their best together: by what they led to, then clicks, then opens', () => {
    const { top } = joined({
      messages: makeCampaignDashboard({ top: [message('m1', { conversions: 5, clicked: 9 }), message('m2', { conversions: 1, clicked: 1, opened: 4 })] }),
      posts: makePostsDashboard({ top: [post('p1', { conversions: 5, clicked: 10 }), post('p2', { conversions: 1, clicked: 1, opened: 5 })] }),
    });
    expect(ids(top)).toEqual(['p1', 'm1', 'p2', 'm2']);
  });

  it('put what is due in the order it is due, and say what each still holds', () => {
    const due = (id: string, scheduled_at: string | null) => makeCampaign({ id, state: 'SCHEDULED', scheduled_at });
    const all = joined({
      messages: makeCampaignDashboard({ upcoming: [due('m1', '2026-12-30T04:30:00.000Z')], running: [message('m2')], attention: [message('m3')], drafts: 2 }),
      posts: makePostsDashboard({ upcoming: [due('p1', '2026-12-01T04:30:00.000Z'), due('p2', null)], running: [post('p3')], attention: [post('p4')], drafts: 1 }),
    });
    expect(ids(all.upcoming)).toEqual(['p2', 'p1', 'm1']);
    expect(ids(all.running)).toEqual(['m2', 'p3']);
    expect(ids(all.attention)).toEqual(['m3', 'p4']);
    expect(all.drafts).toBe(3);
  });

  it('name eight at most', () => {
    const many = Array.from({ length: 6 }, (_, at) => message(`m${at}`));
    expect(joined({ messages: makeCampaignDashboard({ top: many }), posts: makePostsDashboard({ top: many }) }).top).toHaveLength(8);
  });

  it('are nothing while neither is answered', () => {
    expect(joined({})).toEqual({ top: [], upcoming: [], running: [], attention: [], drafts: 0 });
    expect(postsToShow({})).toBeUndefined();
  });

  it('show posts once there are any, and to somebody who works with nothing else from the start', () => {
    const messages = makeCampaignDashboard();
    const none = makePostsDashboard();
    const some = makePostsDashboard({ totals: makeFigures({ campaigns: 1 }) });
    const before = makePostsDashboard({ previous: makeFigures({ campaigns: 1 }) });
    expect(postsToShow({ messages, posts: none })).toBeUndefined();
    expect(postsToShow({ messages, posts: some })).toBe(some);
    expect(postsToShow({ messages, posts: before })).toBe(before);
    expect(postsToShow({ posts: none })).toBe(none);
    expect(postsToShow({ messages })).toBeUndefined();
  });

  it('say of each campaign what it did, in its own words', () => {
    const lines = campaignLines(t, numbers(), () => 'then');
    expect(lines.results(makeCampaign())).toBe('50% opened · 10% clicked · 11 conversions');
    expect(lines.results(makePostCampaign())).toBe('12,400 reached · 310 link clicks · 12 conversions');
    expect(lines.progress(makeCampaign())).toBe('900 of 912 sent');
    expect(lines.progress(makePostCampaign())).toBe('3 posts out');
    expect(lines.progress(makePostCampaign({ stats: makeCampaignStats({ sent: 1 }) }))).toBe('1 post out');
    expect(lines.due(makePostCampaign({ scheduled_at: '2026-12-30T04:30:00.000Z' }))).toBe('then · Duncit India');
    expect(lines.trouble(makePostCampaign({ error: 'The token has expired' }))).toBe('The token has expired');
    expect(lines.trouble(makePostCampaign())).toBe('3 posts out');
  });
});

describe('the funnel', () => {
  it('measures each stage against the one it comes from', () => {
    const stages = funnelStages(t, makeCampaign());
    expect(stages.map((stage) => [stage.key, stage.count, stage.of])).toEqual([
      ['total', 1284, 1284],
      ['reachable', 912, 1284],
      ['sent', 900, 912],
      ['delivered', 880, 900],
      ['opened', 440, 880],
      ['clicked', 88, 880],
      ['conversions', 11, 88],
    ]);
  });

  it('of posts goes from followers to whoever saw one to whoever followed a link', () => {
    const stages = funnelStages(t, makePostCampaign());
    expect(stages.map(({ key, label, count, of, ofLabel }) => [key, label, count, of, ofLabel])).toEqual([
      ['total', 'Followers', 8000, 8000, 'Followers'],
      ['opened', 'Reached', 12400, 8000, 'Followers'],
      ['clicked', 'Clicked', 310, 12400, 'Reached'],
      ['conversions', 'Conversions', 12, 310, 'Clicked'],
    ]);
  });
});

describe('the time line', () => {
  it('has nothing to fill when nothing happened', () => {
    expect(fillTimeline([], 'HOUR')).toEqual([]);
  });

  it('puts the quiet hours back, from one before the first', () => {
    const points = [
      { at: '2026-11-20T23:00', opened: 5, clicked: 1, delivered: 0 },
      { at: '2026-11-21T01:00', opened: 2, clicked: 0, delivered: 0 },
    ];
    expect(fillTimeline(points, 'HOUR').map(({ at, opened }) => [at, opened])).toEqual([
      ['2026-11-20T22:00', 0],
      ['2026-11-20T23:00', 5],
      ['2026-11-21T00:00', 0],
      ['2026-11-21T01:00', 2],
    ]);
  });

  it('steps by the day once it is told by the day', () => {
    const points = [{ at: '2026-11-30', opened: 5, clicked: 1, delivered: 7 }];
    expect(fillTimeline(points, 'DAY').map(({ at }) => at)).toEqual(['2026-11-29', '2026-11-30']);
  });

  it('never grows past what a chart can hold', () => {
    const points = [
      { at: '2000-01-01', opened: 1, clicked: 0, delivered: 0 },
      { at: '2026-01-01', opened: 1, clicked: 0, delivered: 0 },
    ];
    expect(fillTimeline(points, 'DAY')).toHaveLength(2_000);
  });

  it('names a point in the admin’s formats', () => {
    expect(pointLabel(format, '2026-11-20')).toBe('20 Nov 2026');
    expect(pointLabel(format, '2026-11-20T18:00')).toBe('20 Nov 2026 18:00');
  });
});

describe('the best hours', () => {
  it('know the busiest, and how busy every other hour is beside it', () => {
    const grid = heatGrid([
      { weekday: 1, hour: 18, count: 50 },
      { weekday: 6, hour: 10, count: 200 },
      { weekday: 2, hour: 9, count: 200 },
    ]);
    expect(grid.best).toEqual({ weekday: 6, hour: 10, count: 200 });
    expect(grid.share(1, 18)).toBe(0.25);
    expect(grid.share(6, 10)).toBe(1);
    expect(grid.count(3, 3)).toBe(0);
  });

  it('have no busiest while nothing happened', () => {
    const grid = heatGrid([]);
    expect(grid.best).toBeNull();
    expect(grid.share(1, 1)).toBe(0);
  });

  it('cover a week, Monday first, and a day', () => {
    expect(WEEKDAYS).toEqual([2, 3, 4, 5, 6, 7, 1]);
    expect(HOURS).toHaveLength(24);
    expect([hourText(9), hourText(18)]).toEqual(['09:00', '18:00']);
  });
});

describe('the admin’s clock', () => {
  it('reads a moment in the admin’s zone and back to the same moment', () => {
    const moment = new Date('2026-12-12T04:30:15.250Z');
    const wall = wallClock(format, moment);
    expect([wall.getFullYear(), wall.getMonth(), wall.getDate(), wall.getHours(), wall.getMinutes()]).toEqual([2026, 11, 12, 10, 0]);
    expect(momentAt(format, wall).toISOString()).toBe('2026-12-12T04:30:15.250Z');
  });

  it('holds across a change of clocks', () => {
    const newYork = createDateFormatter({ timeZoneAware: true, timeZone: 'America/New_York' });
    // The clocks there went back at 06:00Z that morning: eight o'clock is -05:00, the evening before was -04:00.
    expect(momentAt(newYork, new Date(2026, 10, 1, 8, 0)).toISOString()).toBe('2026-11-01T13:00:00.000Z');
    expect(momentAt(newYork, new Date(2026, 9, 31, 20, 0)).toISOString()).toBe('2026-11-01T00:00:00.000Z');
  });

  it('is this device’s where the admin’s zone is none it knows', () => {
    const unknown = createDateFormatter({ timeZoneAware: true, timeZone: 'Mars/Olympus_Mons' });
    const moment = new Date('2026-12-12T04:30:15.250Z');
    expect(wallClock(unknown, moment)).toEqual(moment);
    expect(dayWindow(unknown, { from: '2026-11-01', to: '2026-11-30' })).toEqual({
      from: new Date(2026, 10, 1).toISOString(),
      to: new Date(2026, 10, 30, 23, 59, 59, 999).toISOString(),
    });
  });

  it('bounds whole days there', () => {
    expect(dayWindow(format, { from: '2026-11-01', to: '2026-11-30' })).toEqual({ from: '2026-10-31T18:30:00.000Z', to: '2026-11-30T18:29:59.999Z' });
  });
});

describe('the questions about a campaign’s people', () => {
  it('are the ones its channel can answer', () => {
    expect(recipientFilters('EMAIL')).not.toContain('REPLIED');
    expect(recipientFilters('WHATSAPP')).toContain('REPLIED');
    expect(recipientFilters('POPUP')).toContain('DISMISSED');
    expect(recipientFilters('POPUP')).not.toContain('UNSUBSCRIBED');
  });

  it('carry a count where the campaign’s figures say it', () => {
    const stats = makeCampaignStats();
    expect(countOf('ALL', stats)).toBe(1284);
    expect(countOf('OPENED', stats)).toBe(440);
    expect(countOf('NOT_OPENED', stats)).toBeNull();
  });
});

describe('what can be done with a campaign', () => {
  it('is everything its state allows, where the channel has a wizard', () => {
    expect(hasWizard('EMAIL')).toBe(true);
    expect(offeredActions({ channel: 'EMAIL', actions: ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE'] })).toEqual(['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE']);
  });

  it('leaves what was sent before campaigns one tab away', () => {
    expect([screensOf('NOTIFICATION').Earlier, screensOf('POPUP').Earlier, screensOf('STATUS').Earlier].every(Boolean)).toBe(true);
    expect(screensOf('EMAIL').Earlier).toBeUndefined();
  });

  it.each(['LAUNCH', 'PAUSE', 'RESUME', 'CANCEL', 'RETRY', 'END', 'DELETE'] as const)('%s is asked about by name, and said once done', (action) => {
    const { question, done } = confirmOf(t, action, makeCampaign({ stats: makeCampaignStats({ pending: 1, failed: 1 }) }));
    expect(question.message).toContain('“Diwali offer”');
    expect(isWords(question.title)).toBe(true);
    expect(question.confirmLabel).toBe(actionLabel(t, action));
    expect(isWords(done)).toBe(true);
  });

  it('warns in red only of what cannot be undone', () => {
    const destructive = (['LAUNCH', 'PAUSE', 'RESUME', 'CANCEL', 'RETRY', 'END', 'DELETE'] as const).filter((action) => confirmOf(t, action, makeCampaign()).question.destructive);
    expect(destructive).toEqual(['CANCEL', 'END', 'DELETE']);
  });

  it('says how many are waiting, one or many', () => {
    const text = (pending: number) => confirmOf(t, 'PAUSE', makeCampaign({ stats: makeCampaignStats({ pending }) })).question.message;
    expect(text(1)).toContain('1 person is still waiting');
    expect(text(1200)).toContain('1,200 people are still waiting');
  });
});

describe('a picked audience', () => {
  it('is nothing until one is picked', () => {
    expect(toAudienceInput(NO_AUDIENCE)).toBeNull();
  });

  it('is a list by its id, or a ready-made one without', () => {
    expect(toAudienceInput({ kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] })).toEqual({ kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] });
    expect(toAudienceInput({ kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] })).toEqual({ kind: 'ALL_USERS', exclude_list_ids: [] });
  });

  it('is read back from a stored campaign, as far as this form can hold it', () => {
    const nobody = { removed: [], forced: [] };
    expect(fromChoice({ kind: 'SUBSCRIBERS', list_id: null, exclude_list_ids: ['l2'], ...nobody })).toEqual({ kind: 'SUBSCRIBERS', list_id: '', exclude_list_ids: ['l2'] });
    expect(fromChoice({ kind: 'NUMBERS', list_id: null, exclude_list_ids: [], ...nobody }).kind).toBe('');
  });

  it('carries whoever was taken out or added by hand, both ways', () => {
    const picked = { exclude_list_ids: [], removed: ['USER:u1'], forced: ['USER:u2'] };
    expect(fromChoice({ kind: 'ALL_USERS', list_id: null, ...picked })).toEqual({ kind: 'ALL_USERS', list_id: '', ...picked });
    expect(toAudienceInput({ kind: 'ALL_USERS', list_id: '', ...picked })).toEqual({ kind: 'ALL_USERS', ...picked });
    expect(toAudienceInput({ kind: 'ALL_USERS', list_id: '', ...picked, forced: [] })).toEqual({ kind: 'ALL_USERS', exclude_list_ids: [], removed: ['USER:u1'] });
  });

  it('is offered ready-made first, then accounts, then leads', () => {
    const options = audienceOptions(CAMPAIGN_LISTS, ['ALL_USERS', 'SUBSCRIBERS']);
    expect(options.map((option) => option.key)).toEqual(['ALL_USERS', 'SUBSCRIBERS', 'l1', 'l2', 'l3']);
    expect(options.map((option) => optionGroup(t, option))).toEqual(['Ready-made', 'Ready-made', 'In-App Audience', 'In-App Audience', 'CRM Audience']);
    expect(optionName(t, options[0])).toBe(audienceKindLabel(t, 'ALL_USERS'));
    expect(optionDetail(t, options[0])).toBe('');
    expect(options.slice(2).map((option) => `${optionName(t, option)}: ${optionDetail(t, option)}`)).toEqual([
      'Pune regulars: 1,284 people · Live',
      'Goa weekenders: 1 person · Fixed',
      'Pune venues: 60 people · Live, add only',
    ]);
  });

  it('kept from a saved campaign is the people or the numbers it was saved with, and nothing else it carries', () => {
    const numbers = [{ name: 'Ravi', extension: '91', number: '9876500001' }];
    const kept = { list_id: 'l1', exclude_list_ids: ['l2'], people: ['u1', 'u2'], numbers };
    expect(toAudienceInput({ ...kept, kind: 'PEOPLE' })).toEqual({ kind: 'PEOPLE', people: ['u1', 'u2'], exclude_list_ids: ['l2'] });
    expect(toAudienceInput({ ...kept, kind: 'NUMBERS' })).toEqual({ kind: 'NUMBERS', numbers, exclude_list_ids: ['l2'] });
    expect(toAudienceInput({ ...kept, kind: 'LIST' })).toEqual({ kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] });
    expect(toAudienceInput({ ...kept, kind: 'ALL_USERS' })).toEqual({ kind: 'ALL_USERS', exclude_list_ids: ['l2'] });
  });

  it('kept from a saved campaign is offered as what it is, under its own heading', () => {
    const options = audienceOptions([], ['ALL_USERS', 'PEOPLE', 'NUMBERS']);
    expect(options.map((option) => [optionGroup(t, option), optionName(t, option), optionDetail(t, option)])).toEqual([
      ['Ready-made', 'Every active Duncit account', ''],
      ['As it was saved', 'People picked one by one', 'Kept from when this campaign was saved. Pick another audience to change it.'],
      ['As it was saved', 'Typed-in numbers', 'Kept from when this campaign was saved. Pick another audience to change it.'],
    ]);
    expect(optionOf(options, { kind: 'NUMBERS', list_id: '', exclude_list_ids: [] })?.key).toBe('NUMBERS');
    expect(optionOf(options.slice(0, 1), { kind: 'NUMBERS', list_id: '', exclude_list_ids: [] })).toBeNull();
    expect((['PEOPLE', 'NUMBERS', 'LIST', 'ALL_USERS', ''] as const).map(isKept)).toEqual([true, true, false, false, false]);
  });

  it('is found again among them, unless its list is gone', () => {
    const options = audienceOptions(CAMPAIGN_LISTS, ['ALL_USERS']);
    expect(optionOf(options, { kind: 'LIST', list_id: 'l3', exclude_list_ids: [] })?.key).toBe('l3');
    expect(optionOf(options, { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] })?.key).toBe('ALL_USERS');
    expect(optionOf(options, { kind: 'LIST', list_id: 'gone', exclude_list_ids: [] })).toBeNull();
    expect(optionOf(options, NO_AUDIENCE)).toBeNull();
  });
});

describe('what the check says', () => {
  const show = (value: number) => value.toLocaleString('en-IN');

  it.each([
    ['EMAIL', 'You picked 1,284 people. 912 can get this email. 372 will be left out.'],
    ['WHATSAPP', 'You picked 1,284 people. 912 can get this WhatsApp message. 372 will be left out.'],
    ['NOTIFICATION', 'You picked 1,284 people. 912 can get this notification. 372 will be left out.'],
    ['POPUP', 'You picked 1,284 people. 912 can see this popup. 372 will be left out.'],
    ['STATUS', 'You picked 1,284 people. 912 can see this status. 372 will be left out.'],
  ] as const)('on %s: %s', (channel, sentence) => {
    expect(checkSentence(t, channel, { total: 1284, reachable: 912 }, show)).toBe(sentence);
  });

  it('leaves the left out unsaid when nobody is', () => {
    expect(checkSentence(t, 'EMAIL', { total: 1, reachable: 1 }, show)).toBe('You picked 1 person. 1 can get this email.');
  });

  it('has a reason for every way the step can be blocked', () => {
    const problems = (['CHECKING', 'FAILED', 'NOBODY', 'NOT_AGREED'] as const).map((problem) => problemText(t, problem));
    expect(new Set(problems).size).toBe(4);
    expect(problems.every(isWords)).toBe(true);
  });
});

describe('when a campaign goes out', () => {
  const now = Date.parse('2026-11-30T06:00:00.000Z');

  it('needs a time only when it is for later', () => {
    expect(scheduleProblem(t, { when: 'NOW', at: '' }, now)).toBeNull();
    expect(scheduleProblem(t, { when: 'DRAFT', at: 'nonsense' }, now)).toBeNull();
    expect(scheduleProblem(t, { when: 'LATER', at: '' }, now)).toBe('Pick a date and time');
  });

  it('refuses a time that has passed', () => {
    expect(scheduleProblem(t, { when: 'LATER', at: '2026-11-30T06:00:00.000Z' }, now)).toContain('That time has passed');
    expect(scheduleProblem(t, { when: 'LATER', at: '2026-11-30T06:00:01.000Z' }, now)).toBeNull();
  });

  it('is sent with a time only for later', () => {
    expect(toScheduleInput({ when: 'LATER', at: '2026-12-01T06:00:00.000Z' })).toEqual({ when: 'LATER', at: '2026-12-01T06:00:00.000Z' });
    expect(toScheduleInput({ when: 'NOW', at: '2026-12-01T06:00:00.000Z' })).toEqual({ when: 'NOW' });
  });
});
