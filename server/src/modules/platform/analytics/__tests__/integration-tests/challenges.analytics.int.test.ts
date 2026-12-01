/**
 * Analytics > Challenges against a real database: pod challenges by period and
 * status, the people on their rosters, templates and tools, published results,
 * and the leaderboard points ledger by board.
 */
import { Types } from 'mongoose';
import { ChallengeModel } from '@modules/engagement/challenge/challenge.model';
import { ChallengeResultModel } from '@modules/engagement/challenge/runtime/challengeLedger.model';
import { PodChallengeModel } from '@modules/engagement/challenge/runtime/podChallenge.model';
import { ChallengeToolModel } from '@modules/engagement/challenge/tools/challengeTool.model';
import { LeaderboardPointModel } from '@modules/engagement/leaderboard/leaderboard.model';
import { challengesAnalytics } from '../../entity/challenges.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const MINUTE = 60_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const QUIZ_NIGHT = new Types.ObjectId();
const RELAY = new Types.ObjectId();
const DELETED = new Types.ObjectId();
const id = () => new Types.ObjectId();

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((breakdownOf(page, key)?.slices ?? []).map((slice) => [slice.key, slice.value]));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  page.trends
    .find((item) => item.key === trendKey)
    ?.series.find((item) => item.key === seriesKey)
    ?.values.reduce((sum, value) => sum + value, 0);

interface Seed {
  status: string;
  template?: Types.ObjectId;
  name?: string;
  created: Date;
  started?: Date;
  /** Minutes of play before `completed_at`. */
  played?: number;
  ended?: Date;
  mode?: 'INDIVIDUAL' | 'TEAM';
  competitors?: number;
  players?: number;
  tools?: string[];
}

const people = (count: number) => Array.from({ length: count }, (_, index) => ({ name: `P${index}` }));
const endOf = (row: Seed) => row.ended ?? (row.started && row.played ? new Date(row.started.getTime() + row.played * MINUTE) : null);

const seedChallenges = (rows: Seed[]) =>
  PodChallengeModel.collection.insertMany(
    rows.map((row) => ({
      pod_id: id(),
      template_id: row.template ?? QUIZ_NIGHT,
      name: row.name ?? 'A challenge',
      status: row.status,
      participant_mode: row.mode ?? 'INDIVIDUAL',
      ...(row.competitors === undefined ? {} : { competitors: people(row.competitors) }),
      ...(row.players === undefined ? {} : { players: people(row.players) }),
      ...(row.tools ? { tools: row.tools.map((type) => ({ instance_id: String(id()), tool_type: type })) } : {}),
      created_at: row.created,
      started_at: row.started ?? null,
      completed_at: endOf(row),
    }))
  );

const seedPoints = (rows: Array<{ board: string; user: Types.ObjectId; points: number; at: Date }>) =>
  LeaderboardPointModel.collection.insertMany(
    rows.map((row) => ({
      category: row.board,
      user_id: row.user,
      points: row.points,
      source_type: 'POD_JOIN',
      source_id: String(id()),
      created_at: row.at,
    }))
  );

async function seed() {
  await ChallengeModel.collection.insertMany([
    { _id: QUIZ_NIGHT, name: 'Quiz night', is_active: true },
    { _id: RELAY, name: 'Relay race', is_active: true },
    { _id: id(), name: 'Old one', is_active: false },
  ]);
  await ChallengeToolModel.collection.insertMany([
    { tool_type: 'QUIZ', name: 'Quiz tool' },
    { tool_type: 'TIMER', name: 'Stopwatch' },
  ]);
  await seedChallenges([
    { status: 'COMPLETED', created: ago(3), started: ago(2), played: 30, competitors: 4, tools: ['QUIZ', 'TIMER', 'QUIZ'] },
    { status: 'ARCHIVED', created: ago(6), started: ago(5), played: 60, competitors: 6, tools: ['QUIZ'] },
    // Started and then called off: it never counts as completed.
    { status: 'CANCELLED', created: ago(5), started: ago(4), ended: ago(4), competitors: 2, tools: ['BUZZER'] },
    { status: 'LIVE', template: RELAY, created: ago(1), started: ago(1), mode: 'TEAM', competitors: 2, players: 8, tools: ['TIMER'] },
    { status: 'PAUSED', template: DELETED, name: 'Spelling bee', created: ago(1), started: ago(1), tools: [] },
    { status: 'DRAFT', created: ago(2) },
    // Archived without ever starting: cancelled first, so not played out.
    { status: 'ARCHIVED', created: ago(8), ended: ago(7) },
    // The previous period.
    { status: 'COMPLETED', created: ago(41), started: ago(40), played: 90, competitors: 5 },
    { status: 'COMPLETED', created: ago(95), started: ago(90), played: 10, competitors: 9 },
  ]);
  await ChallengeResultModel.collection.insertMany([
    { challenge_id: id(), version: 1, is_current: false, published_at: ago(2) },
    { challenge_id: id(), version: 2, is_current: true, published_at: ago(1) },
    { challenge_id: id(), version: 1, is_current: true, published_at: ago(40) },
  ]);
  const [asha, ravi] = [id(), id()];
  await seedPoints([
    { board: 'USER', user: asha, points: 10, at: ago(1) },
    { board: 'USER', user: asha, points: 10, at: ago(2) },
    { board: 'USER', user: ravi, points: 10, at: ago(3) },
    { board: 'HOST', user: asha, points: 25, at: ago(3) },
    { board: 'VENUE', user: ravi, points: 5, at: ago(33) },
    { board: 'BRAND', user: ravi, points: 99, at: ago(80) },
  ]);
}

describe('challengesAnalytics', () => {
  it('counts challenges added, started and completed, with the previous period beside them', async () => {
    await seed();
    const page = await challengesAnalytics(window);

    expect(kpi(page, 'chl_created')).toMatchObject({ value: 7, previous: 1 });
    expect(kpi(page, 'chl_started')).toMatchObject({ value: 5, previous: 1 });
    expect(kpi(page, 'chl_completed')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'chl_completion_rate')).toMatchObject({ value: 40, previous: 100, format: 'PERCENT' });
    expect(kpi(page, 'chl_play_time')).toMatchObject({ value: 45 * MINUTE, previous: 90 * MINUTE, format: 'DURATION' });
    expect(kpi(page, 'chl_results')).toMatchObject({ value: 1, previous: 1 });
  });

  it('counts a team’s players rather than its teams', async () => {
    await seed();
    const page = await challengesAnalytics(window);

    // 4 + 6 + 2 individuals and 8 team players; the paused one has nobody yet.
    expect(kpi(page, 'chl_participants')).toMatchObject({ value: 20, previous: 5 });
    expect(kpi(page, 'chl_avg_participants')).toMatchObject({ value: 4, previous: 5, format: 'DECIMAL' });
  });

  it('counts what is live and which templates are on right now, as the console does', async () => {
    await seed();
    const page = await challengesAnalytics(window);

    expect(kpi(page, 'chl_live')).toMatchObject({ value: 2, previous: null });
    expect(kpi(page, 'chl_templates')).toMatchObject({ value: 2, previous: null });
  });

  it('adds up the points ledger, and counts a person once however often they earned', async () => {
    await seed();
    const page = await challengesAnalytics(window);

    expect(kpi(page, 'chl_points')).toMatchObject({ value: 55, previous: 5 });
    expect(kpi(page, 'chl_earners')).toMatchObject({ value: 2, previous: 1 });
    expect(slices(page, 'chl_points_by_board')).toEqual({ USER: 30, HOST: 25, CLUB_ADMIN: 0, VENUE: 0, BRAND: 0 });
    expect(slices(page, 'chl_earners_by_board')).toEqual({ USER: 2, HOST: 1, CLUB_ADMIN: 0, VENUE: 0, BRAND: 0 });
  });

  it('splits every challenge by status, and the started ones by mode and tool', async () => {
    await seed();
    const page = await challengesAnalytics(window);

    expect(slices(page, 'chl_by_status')).toEqual({
      DRAFT: 1,
      SCHEDULED: 0,
      LIVE: 1,
      PAUSED: 1,
      COMPLETED: 3,
      CANCELLED: 1,
      ARCHIVED: 2,
    });
    expect(breakdownOf(page, 'chl_by_status')?.scope).toBe('ALL_TIME');
    expect(slices(page, 'chl_by_mode')).toEqual({ INDIVIDUAL: 4, TEAM: 1 });
    // A challenge with two quizzes uses the tool once; a tool no longer in Tool Master keeps its key.
    expect(breakdownOf(page, 'chl_by_tool')?.slices).toEqual([
      { key: 'QUIZ', label: 'Quiz tool', value: 2 },
      { key: 'TIMER', label: 'Stopwatch', value: 2 },
      { key: 'BUZZER', label: null, value: 1 },
    ]);
  });

  it('draws the period’s totals over its buckets', async () => {
    await seed();
    const page = await challengesAnalytics(window);

    expect(seriesTotal(page, 'chl_activity', 'chl_created')).toBe(7);
    expect(seriesTotal(page, 'chl_activity', 'chl_started')).toBe(5);
    expect(seriesTotal(page, 'chl_activity', 'chl_completed')).toBe(2);
    expect(seriesTotal(page, 'chl_taking_part', 'chl_participants')).toBe(20);
    expect(seriesTotal(page, 'chl_ledger', 'chl_points')).toBe(55);
  });

  it('ranks templates by challenges started, naming a deleted one by its challenge', async () => {
    await seed();
    const page = await challengesAnalytics(window);

    expect(page.leaderboard?.rows).toMatchObject([
      { id: String(QUIZ_NIGHT), name: 'Quiz night', values: [3, 2, 66.7, 12, 4] },
      { id: String(RELAY), name: 'Relay race', values: [1, 0, 0, 8, 8] },
      { id: String(DELETED), name: 'Spelling bee', values: [1, 0, 0, 0, 0] },
    ]);
  });

  it('links every widget to its page in the Challenges console', async () => {
    await seed();
    const page = await challengesAnalytics(window);

    expect(page.link).toEqual({ surface: 'challenge', path: '/pod-challenges' });
    expect(kpi(page, 'chl_live')?.link).toEqual({ surface: 'challenge', path: '/live' });
    expect(kpi(page, 'chl_results')?.link).toEqual({ surface: 'challenge', path: '/results' });
    expect(kpi(page, 'chl_points')?.link).toEqual({ surface: 'challenge', path: '/leaderboard/points' });
    expect(kpi(page, 'chl_earners')?.link).toEqual({ surface: 'challenge', path: '/leaderboard' });
    expect(breakdownOf(page, 'chl_by_tool')?.link).toEqual({ surface: 'challenge', path: '/tools' });
    expect(page.leaderboard?.link).toEqual({ surface: 'challenge', path: '/challenges' });
    expect([...page.kpis, ...page.trends, ...page.breakdowns].filter((widget) => !widget.link)).toEqual([]);
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await challengesAnalytics(window);

    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.filter((item) => item.value !== 0)).toEqual([]);
    expect(page.breakdowns.flatMap((item) => item.slices).filter((slice) => slice.value !== 0)).toEqual([]);
    expect(page.trends.flatMap((item) => item.series.flatMap((line) => line.values)).filter((value) => value !== 0)).toEqual([]);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
