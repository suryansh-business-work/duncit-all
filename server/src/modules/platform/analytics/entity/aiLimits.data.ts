import { AiLimitRequestModel, AiUsageCounterModel } from '@modules/ai/aiLimits/aiLimits.model';
import { personRows, placeRows } from '@modules/ai/aiLimits/aiLimits.rows';
import { getAiLimitSettings } from '@modules/ai/aiLimits/aiLimits.settings';
import { AI_REQUEST_STATUSES, type AiRequestStatus } from '@modules/ai/aiLimits/aiLimits.types';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { McpToolCallModel } from '@microservices/mcp/usage/usage.model';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import {
  distinctPerPeriod,
  named,
  perDay,
  tallyOf,
  whenTrue,
  type CountRow,
  type PeriodCount,
  type PeriodDayKey,
  type Tally,
} from './aggregates';

/**
 * What the AI limits analytics page reads: the OpenAI call log, the running
 * counters each limit is checked against, the requests for more usage, and the
 * tool calls people's own AI apps made. Where every limit stands right now
 * comes from the same rows AI > Usage & Limits lists, so the two agree.
 */

/** A call that was stopped before it was sent: over a limit, AI switched off, or no key set. */
const REFUSED = { $eq: ['$status', 'SKIPPED'] };
const SENT = { $ne: ['$status', 'SKIPPED'] };
const DECIDED: AiRequestStatus[] = ['APPROVED', 'REJECTED'];
/** A call with a connection behind it came from a person's own AI app; Duncit's own agents have none. */
const OWN_APP = { connection_id: { $ne: null } };

export interface AiCallDay {
  _id: PeriodDayKey;
  /** Calls that were sent, whether or not they were answered. */
  calls: number;
  refused: number;
}

const loadCallDays = (window: AnalyticsWindow) =>
  OpenAiUsageLogModel.aggregate<AiCallDay>(
    perDay('created_at', window, { calls: whenTrue(SENT), refused: whenTrue(REFUSED) })
  );

const loadRefusedPeople = (window: AnalyticsWindow) =>
  OpenAiUsageLogModel.aggregate<PeriodCount>([
    { $match: { status: 'SKIPPED', user_id: { $nin: ['', null] }, ...inEitherPeriod('created_at', window) } },
    ...distinctPerPeriod('$user_id', '$created_at', window),
  ]);

export interface AppUseRow {
  _id: string;
  calls: number;
  refused: number;
  usd: number;
  people: number;
}

export interface ChannelSpendRow {
  _id: string;
  usd: number;
}

/** The period's calls by the app they came from, and its spend by channel. */
async function loadPlaces(window: AnalyticsWindow) {
  const [mix] = await OpenAiUsageLogModel.aggregate<{ apps: AppUseRow[]; channels: ChannelSpendRow[] }>([
    { $match: { created_at: inRange(window.from, window.to) } },
    {
      $facet: {
        apps: [
          {
            $group: {
              _id: named('$app'),
              calls: whenTrue(SENT),
              refused: whenTrue(REFUSED),
              usd: { $sum: '$cost_usd' },
              people: { $addToSet: '$user_id' },
            },
          },
          { $set: { people: { $size: { $setDifference: ['$people', ['', null]] } } } },
        ],
        channels: [{ $group: { _id: named('$channel'), usd: { $sum: '$cost_usd' } } }],
      },
    },
  ]);
  return mix;
}

/**
 * Limits that ran out, per day. A counter is written whenever it changes, so
 * one that ran out in either period was updated since the older one began:
 * that is the indexed date the read is bound by.
 */
const loadReached = (window: AnalyticsWindow) =>
  AiUsageCounterModel.aggregate<CountRow>([
    { $match: { updated_at: { $gte: window.prevFrom } } },
    ...perDay('reached_at', window),
  ]);

export interface DecisionDay {
  _id: PeriodDayKey;
  approved: number;
  rejected: number;
  granted: number;
}

const loadDecisions = (window: AnalyticsWindow) =>
  AiLimitRequestModel.aggregate<DecisionDay>([
    { $match: { status: { $in: DECIDED } } },
    ...perDay('decided_at', window, {
      approved: whenTrue({ $eq: ['$status', 'APPROVED'] }),
      rejected: whenTrue({ $eq: ['$status', 'REJECTED'] }),
      granted: whenTrue({ $eq: ['$status', 'APPROVED'] }, '$granted_usd'),
    }),
  ]);

/** Requests by when they were filed. Naming the statuses lets the status and date index serve both reads. */
const FILED = { status: { $in: [...AI_REQUEST_STATUSES] } };

const loadRequests = (window: AnalyticsWindow) =>
  Promise.all([
    AiLimitRequestModel.aggregate<CountRow>([{ $match: FILED }, ...perDay('created_at', window)]),
    AiLimitRequestModel.aggregate<Tally>([
      { $match: { ...FILED, created_at: inRange(window.from, window.to) } },
      tallyOf('$status'),
    ]),
    AiLimitRequestModel.countDocuments({ status: 'PENDING' }),
  ]);

const loadOwnApps = (window: AnalyticsWindow) =>
  Promise.all([
    McpToolCallModel.aggregate<CountRow>([{ $match: OWN_APP }, ...perDay('created_at', window)]),
    McpToolCallModel.aggregate<Tally>([
      { $match: { ...OWN_APP, created_at: inRange(window.from, window.to) } },
      tallyOf('$client_name'),
    ]),
  ]);

/** Where every limit stands right now, as the console lists it. */
async function loadStandings() {
  const settings = await getAiLimitSettings();
  const [people, places] = await Promise.all([personRows(settings), placeRows(settings)]);
  return { people, ...places };
}

export async function loadAiLimits(window: AnalyticsWindow) {
  const [days, refusedPeople, places, reached, decisions, requests, own, standings] = await Promise.all([
    loadCallDays(window),
    loadRefusedPeople(window),
    loadPlaces(window),
    loadReached(window),
    loadDecisions(window),
    loadRequests(window),
    loadOwnApps(window),
    loadStandings(),
  ]);
  const [filed, byStatus, pending] = requests;
  const [ownDays, ownClients] = own;
  return { days, refusedPeople, places, reached, decisions, filed, byStatus, pending, ownDays, ownClients, standings };
}

export type AiLimitsData = Awaited<ReturnType<typeof loadAiLimits>>;
