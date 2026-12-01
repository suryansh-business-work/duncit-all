import { AskDuncitActionModel, ACTION_STATUSES } from '@modules/ai/askDuncit/actions/askDuncitAction.model';
import { AskDuncitAuditModel, type AuditType } from '@modules/ai/askDuncit/audit/askDuncitAudit.model';
import { ASK_DUNCIT_ROLE_KEYS } from '@modules/ai/askDuncit/askDuncit.constants';
import { AskDuncitConversationModel } from '@modules/ai/askDuncit/conversation/askDuncitConversation.model';
import { AskDuncitMessageModel } from '@modules/ai/askDuncit/conversation/askDuncitMessage.model';
import { OPENAI_TASKS } from '@modules/ai/openaiUsage/openaiUsage.tasks';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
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
 * What the Ask Duncit analytics page reads. Activity comes from the audit trail
 * (one row per question, answer, tool call, violation) and money from the
 * OpenAI call log, exactly as the AI portal's Ask Duncit dashboard counts them.
 * No question, answer or file is read: only what kind of thing happened.
 */

/** The audit rows the page counts per day. */
const COUNTED: AuditType[] = [
  'QUERY',
  'RESPONSE',
  'TOOL_CALL',
  'ACTION_EXECUTED',
  'OUT_OF_CONTEXT',
  'VIOLATION',
  'HANDOVER',
  'ERROR',
];
const MIXED: AuditType[] = ['QUERY', 'TOOL_CALL', 'VIOLATION'];
/** The area every Ask Duncit call is priced under: answers, checks, memory and voice. */
const ASK_MODULE = OPENAI_TASKS['ask_duncit.chat'].module;

const whenType = (type: AuditType, value: number | string = 1) => whenTrue({ $eq: ['$type', type] }, value);

export interface AskDay {
  _id: PeriodDayKey;
  messages: number;
  answers: number;
  /** Summed answer time, for the average. */
  answer_ms: number;
  tool_calls: number;
  actions_done: number;
  out_of_context: number;
  violations: number;
  handovers: number;
  errors: number;
}

const loadDays = (window: AnalyticsWindow) =>
  AskDuncitAuditModel.aggregate<AskDay>([
    { $match: { type: { $in: COUNTED } } },
    ...perDay('created_at', window, {
      messages: whenType('QUERY'),
      answers: whenType('RESPONSE'),
      answer_ms: whenType('RESPONSE', '$latency_ms'),
      tool_calls: whenType('TOOL_CALL'),
      actions_done: whenType('ACTION_EXECUTED'),
      out_of_context: whenType('OUT_OF_CONTEXT'),
      violations: whenType('VIOLATION'),
      handovers: whenType('HANDOVER'),
      errors: whenType('ERROR'),
    }),
  ]);

const loadPeople = (window: AnalyticsWindow) =>
  AskDuncitAuditModel.aggregate<PeriodCount>([
    { $match: { type: 'QUERY', user_id: { $nin: ['', null] }, ...inEitherPeriod('created_at', window) } },
    ...distinctPerPeriod('$user_id', '$created_at', window),
  ]);

/** Conversations by when they were started. Naming the roles lets the role and date index serve it. */
const loadConversations = (window: AnalyticsWindow) =>
  AskDuncitConversationModel.aggregate<CountRow>([
    { $match: { role_key: { $in: [...ASK_DUNCIT_ROLE_KEYS] } } },
    ...perDay('created_at', window),
  ]);

export interface AnswerQuality {
  _id: PeriodDayKey;
  /** Answers the checker scored. */
  evaluated: number;
  resolved: number;
  up: number;
  down: number;
}

const loadQuality = (window: AnalyticsWindow) =>
  AskDuncitMessageModel.aggregate<AnswerQuality>([
    { $match: { role: 'assistant' } },
    ...perDay('created_at', window, {
      evaluated: whenTrue({ $in: ['$resolved', [true, false]] }),
      resolved: whenTrue({ $eq: ['$resolved', true] }),
      up: whenTrue({ $eq: ['$feedback.rating', 'UP'] }),
      down: whenTrue({ $eq: ['$feedback.rating', 'DOWN'] }),
    }),
  ]);

export interface SpendDay {
  _id: PeriodDayKey;
  usd: number;
}

const loadSpend = (window: AnalyticsWindow) =>
  OpenAiUsageLogModel.aggregate<SpendDay>([
    { $match: { module: ASK_MODULE } },
    ...perDay('created_at', window, { usd: { $sum: '$cost_usd' } }),
  ]);

export interface ToolRow {
  _id: string;
  calls: number;
  people: number;
  failed: number;
  ms: number;
}

interface AuditMix {
  surfaces: Tally[];
  roles: Tally[];
  violations: Tally[];
  outcomes: Tally[];
  tools: ToolRow[];
}

/** The period's questions by place and role, its violations by kind, and how its tool calls went. */
async function loadMix(window: AnalyticsWindow): Promise<AuditMix> {
  const [mix] = await AskDuncitAuditModel.aggregate<AuditMix>([
    { $match: { type: { $in: MIXED }, created_at: inRange(window.from, window.to) } },
    {
      $facet: {
        surfaces: [{ $match: { type: 'QUERY' } }, tallyOf(named('$surface'))],
        roles: [{ $match: { type: 'QUERY' } }, tallyOf(named('$role_key'))],
        violations: [{ $match: { type: 'VIOLATION' } }, tallyOf('$violation_kind')],
        outcomes: [{ $match: { type: 'TOOL_CALL' } }, tallyOf('$status')],
        tools: [
          { $match: { type: 'TOOL_CALL' } },
          {
            $group: {
              _id: '$tool',
              calls: { $sum: 1 },
              people: { $addToSet: '$user_id' },
              failed: whenTrue({ $ne: ['$status', 'OK'] }),
              ms: { $sum: '$latency_ms' },
            },
          },
          { $set: { people: { $size: { $setDifference: ['$people', ['', null]] } } } },
          { $sort: { calls: -1, _id: 1 } },
          { $limit: 10 },
        ],
      },
    },
  ]);
  return mix;
}

/** The changes Ask Duncit proposed in the period, by where each one ended up. */
const loadActions = (window: AnalyticsWindow) =>
  AskDuncitActionModel.aggregate<Tally>([
    { $match: { status: { $in: [...ACTION_STATUSES] }, created_at: inRange(window.from, window.to) } },
    tallyOf('$status'),
  ]);

export async function loadAskDuncit(window: AnalyticsWindow) {
  const [days, people, conversations, quality, spend, mix, actions] = await Promise.all([
    loadDays(window),
    loadPeople(window),
    loadConversations(window),
    loadQuality(window),
    loadSpend(window),
    loadMix(window),
    loadActions(window),
  ]);
  return { days, people, conversations, quality, spend, mix, actions };
}

export type AskDuncitData = Awaited<ReturnType<typeof loadAskDuncit>>;
