import type { Types } from 'mongoose';
import { ChallengeModel } from '@modules/engagement/challenge/challenge.model';
import type { ChallengeStatus } from '@modules/engagement/challenge/runtime/challenge.lifecycle';
import { ChallengeResultModel } from '@modules/engagement/challenge/runtime/challengeLedger.model';
import { PodChallengeModel } from '@modules/engagement/challenge/runtime/podChallenge.model';
import { ChallengeToolModel } from '@modules/engagement/challenge/tools/challengeTool.model';
import { LEADERBOARD_CATEGORIES, LeaderboardPointModel } from '@modules/engagement/leaderboard/leaderboard.model';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { perDay, periodGroup, tallyOf, type CountRow, type PeriodDayKey, type Tally } from './aggregates';

/**
 * Everything the Challenges analytics page reads: the challenges run on pods,
 * the templates and tools they use, and the leaderboard's points ledger.
 */

/** Played to the end, by the console's own rule: a completed challenge may have been archived since. */
const PLAYED_OUT: readonly ChallengeStatus[] = ['COMPLETED', 'ARCHIVED'];
const LIVE_NOW: readonly ChallengeStatus[] = ['LIVE', 'PAUSED'];

const playedOut = { $sum: { $cond: [{ $in: ['$status', [...PLAYED_OUT]] }, 1, 0] } };

const sizeOf = (field: string) => ({ $size: { $ifNull: [field, []] } });

/** The people taking part: every player of the teams, or every competitor on their own. */
const participants = {
  $sum: { $cond: [{ $eq: ['$participant_mode', 'TEAM'] }, sizeOf('$players'), sizeOf('$competitors')] },
};

/* ------------------------------ pod challenges ------------------------------ */

export const createdDays = (window: AnalyticsWindow) =>
  PodChallengeModel.aggregate<CountRow>(perDay('created_at', window));

export interface StartedDay extends CountRow {
  played_out: number;
  participants: number;
}

export const startedDays = (window: AnalyticsWindow) =>
  PodChallengeModel.aggregate<StartedDay>(
    perDay('started_at', window, { value: { $sum: 1 }, played_out: playedOut, participants })
  );

export interface CompletedDay extends CountRow {
  play_ms: number;
}

/** Cancelling stamps `completed_at` too, so only a challenge that started and was played out counts. */
export const completedDays = (window: AnalyticsWindow) =>
  PodChallengeModel.aggregate<CompletedDay>([
    {
      $match: {
        status: { $in: [...PLAYED_OUT] },
        started_at: { $ne: null },
        ...inEitherPeriod('completed_at', window),
      },
    },
    periodGroup('completed_at', window, {
      value: { $sum: 1 },
      play_ms: { $sum: { $subtract: ['$completed_at', '$started_at'] } },
    }),
  ]);

/** Challenges whose result was published for the first time: a correction is the next version. */
export const publishedDays = (window: AnalyticsWindow) =>
  ChallengeResultModel.aggregate<CountRow>([
    { $match: { version: 1, ...inEitherPeriod('published_at', window) } },
    periodGroup('published_at', window),
  ]);

export const liveChallenges = () => PodChallengeModel.countDocuments({ status: { $in: [...LIVE_NOW] } });

export const activeTemplates = () => ChallengeModel.countDocuments({ is_active: true });

export const challengeStatuses = () => PodChallengeModel.aggregate<Tally>([tallyOf('$status')]);

export const startedByMode = (from: Date, to: Date) =>
  PodChallengeModel.aggregate<Tally>([{ $match: { started_at: inRange(from, to) } }, tallyOf('$participant_mode')]);

/** Started challenges per tool type. A challenge with two counters uses the tool once. */
export const startedByTool = (from: Date, to: Date) =>
  PodChallengeModel.aggregate<Tally>([
    { $match: { started_at: inRange(from, to) } },
    { $project: { types: { $setUnion: [{ $ifNull: ['$tools.tool_type', []] }] } } },
    { $unwind: '$types' },
    tallyOf('$types'),
  ]);

/** The tools as Tool Master names them. */
export async function toolNames(): Promise<Map<string, string>> {
  const tools = await ChallengeToolModel.find({})
    .select('tool_type name')
    .lean<Array<{ tool_type: string; name: string }>>();
  return new Map(tools.map((tool) => [tool.tool_type, tool.name]));
}

export interface TemplateRow {
  _id: Types.ObjectId;
  /** What the latest of its challenges was called, for a template deleted since. */
  name: string;
  started: number;
  played_out: number;
  participants: number;
}

/** The ten templates started most in the period. */
export const topTemplates = (from: Date, to: Date) =>
  PodChallengeModel.aggregate<TemplateRow>([
    { $match: { started_at: inRange(from, to) } },
    { $sort: { started_at: 1 } },
    {
      $group: {
        _id: '$template_id',
        name: { $last: '$name' },
        started: { $sum: 1 },
        played_out: playedOut,
        participants,
      },
    },
    { $sort: { started: -1, participants: -1, _id: 1 } },
    { $limit: 10 },
  ]);

export async function templateNames(ids: readonly Types.ObjectId[]): Promise<Map<string, string>> {
  const templates = await ChallengeModel.find({ _id: { $in: ids } })
    .select('name')
    .lean<Array<{ _id: Types.ObjectId; name: string }>>();
  return new Map(templates.map((template) => [template._id.toHexString(), template.name]));
}

/* ------------------------------ leaderboard points ------------------------------ */

/** Naming every board keeps the read on the `category, created_at` index. */
const EVERY_BOARD = { category: { $in: [...LEADERBOARD_CATEGORIES] } };

export interface PointsDay {
  _id: PeriodDayKey;
  points: number;
}

export const pointsDays = (window: AnalyticsWindow) =>
  LeaderboardPointModel.aggregate<PointsDay>([
    { $match: { ...EVERY_BOARD, ...inEitherPeriod('created_at', window) } },
    periodGroup('created_at', window, { points: { $sum: '$points' } }),
  ]);

/** How many different people earned a point, whichever boards they earned it on. */
export async function pointEarners(from: Date, to: Date): Promise<number> {
  const [row] = await LeaderboardPointModel.aggregate<{ count: number }>([
    { $match: { ...EVERY_BOARD, created_at: inRange(from, to) } },
    { $group: { _id: '$user_id' } },
    { $count: 'count' },
  ]);
  return row?.count ?? 0;
}

export interface BoardRow {
  _id: string;
  points: number;
  people: number;
}

/** Points and people per board. Someone on two boards counts once on each. */
export const boardRows = (from: Date, to: Date) =>
  LeaderboardPointModel.aggregate<BoardRow>([
    { $match: { ...EVERY_BOARD, created_at: inRange(from, to) } },
    { $group: { _id: { category: '$category', user: '$user_id' }, points: { $sum: '$points' } } },
    { $group: { _id: '$_id.category', points: { $sum: '$points' }, people: { $sum: 1 } } },
  ]);
