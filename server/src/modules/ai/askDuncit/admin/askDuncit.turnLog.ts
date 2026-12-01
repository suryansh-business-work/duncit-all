import { Types } from 'mongoose';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { pubAction, askDuncitActions } from '../actions/askDuncit.actions';
import { maskSensitiveText } from '../audit/askDuncit.redact';
import { AskDuncitAuditModel, type IAskDuncitAudit } from '../audit/askDuncitAudit.model';
import { AskDuncitMessageModel, type IAskDuncitMessage, type MessageToolCall } from '../conversation/askDuncitMessage.model';
import { pubAudit } from './askDuncit.adminTables';

/**
 * Ask Duncit Logs: one row per question, with what came of it — and, opened,
 * everything that went into the answer (context, searches, tool calls, events),
 * so "why could it not answer this?" has an answer. Operators read masked text.
 */

/** How a question ended, as an operator scans for it. */
export const TURN_OUTCOMES = ['ANSWERED', 'LOW_CONFIDENCE', 'UNRESOLVED', 'OUT_OF_CONTEXT', 'BLOCKED', 'FAILED', 'STOPPED', 'RUNNING'] as const;
export type TurnOutcome = (typeof TURN_OUTCOMES)[number];

export function outcomeOf(message: Pick<IAskDuncitMessage, 'status' | 'error_code' | 'out_of_context' | 'low_confidence' | 'resolved'>): TurnOutcome {
  if (message.error_code === 'INJECTION_BLOCKED') return 'BLOCKED';
  if (message.status === 'FAILED') return 'FAILED';
  if (message.status === 'STREAMING') return 'RUNNING';
  if (message.status === 'STOPPED') return 'STOPPED';
  if (message.out_of_context) return 'OUT_OF_CONTEXT';
  if (message.low_confidence) return 'LOW_CONFIDENCE';
  return message.resolved === false ? 'UNRESOLVED' : 'ANSWERED';
}

/** The same rule as a database filter, so the outcome can be filtered on the server. */
export const OUTCOME_FILTER: Readonly<Record<TurnOutcome, Record<string, unknown>>> = {
  BLOCKED: { error_code: 'INJECTION_BLOCKED' },
  FAILED: { status: 'FAILED', error_code: { $ne: 'INJECTION_BLOCKED' } },
  RUNNING: { status: 'STREAMING' },
  STOPPED: { status: 'STOPPED' },
  OUT_OF_CONTEXT: { status: 'COMPLETE', out_of_context: true, error_code: { $ne: 'INJECTION_BLOCKED' } },
  LOW_CONFIDENCE: { status: 'COMPLETE', out_of_context: false, low_confidence: true },
  UNRESOLVED: { status: 'COMPLETE', out_of_context: false, low_confidence: false, resolved: false },
  ANSWERED: { status: 'COMPLETE', out_of_context: false, low_confidence: false, resolved: { $ne: false }, error_code: { $ne: 'INJECTION_BLOCKED' } },
};

const TURN_TABLE: TableEntityConfig = {
  searchFields: ['content', 'user_id', 'eval_reason'],
  sortFields: { created_at: 'created_at', latency_ms: 'latency_ms', cost_usd: 'cost_usd', confidence: 'confidence' },
  filterFields: {
    user_id: { type: 'string' },
    model: { type: 'string' },
    'feedback.rating': { type: 'enum' },
    confidence: { type: 'number' },
    latency_ms: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** The QUERY audit row of each answer: the masked question and who asked it, from where. */
async function questionsOf(messageIds: readonly string[]): Promise<Map<string, IAskDuncitAudit>> {
  const rows = await AskDuncitAuditModel.find({ type: 'QUERY', message_id: { $in: messageIds } }).lean<IAskDuncitAudit[]>();
  return new Map(rows.map((row) => [row.message_id ?? '', row]));
}

const toolLabel = (call: MessageToolCall) => `${call.title || call.name}: ${call.status}`;

function pubTurn(message: IAskDuncitMessage, question: IAskDuncitAudit | undefined) {
  return {
    id: String(message._id),
    conversation_id: String(message.conversation_id),
    user_id: message.user_id,
    user_name: question?.user_name ?? '',
    role_key: question?.role_key ?? '',
    surface: question?.surface ?? '',
    locale: question?.locale ?? '',
    page_route: question?.page_route ?? '',
    question: question?.query ?? '',
    answer: maskSensitiveText(message.content, 400),
    outcome: outcomeOf(message),
    tools: (message.tool_calls ?? []).map(toolLabel),
    confidence: message.confidence ?? null,
    feedback_rating: message.feedback?.rating ?? null,
    model: message.model,
    tokens: message.prompt_tokens + message.completion_tokens,
    cost_usd: message.cost_usd,
    latency_ms: message.latency_ms,
    first_token_ms: message.first_token_ms,
    error_code: message.error_code ?? '',
    created_at: message.created_at.toISOString(),
  };
}

const plain = <T>(doc: T): T => {
  const withToObject = doc as T & { toObject?: () => T };
  return typeof withToObject.toObject === 'function' ? withToObject.toObject() : doc;
};

export const askDuncitTurnLog = {
  async table(query: TableQueryInput | null | undefined, filter: { outcome?: TurnOutcome | null; user_id?: string | null }) {
    const base = {
      role: 'assistant',
      ...(filter.outcome ? OUTCOME_FILTER[filter.outcome] : {}),
      ...(filter.user_id ? { user_id: filter.user_id } : {}),
    };
    const page = await runTableQuery<IAskDuncitMessage>(AskDuncitMessageModel, base, query, TURN_TABLE);
    const messages = page.docs.map(plain);
    const questions = await questionsOf(messages.map((message) => String(message._id)));
    return {
      rows: messages.map((message) => pubTurn(message, questions.get(String(message._id)))),
      total: page.total,
      page: page.page,
      page_size: page.page_size,
    };
  },

  /** One question in full: the answer, the trace behind it, and every event of the turn. */
  async detail(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    const message = await AskDuncitMessageModel.findOne({ _id: id, role: 'assistant' }).lean<IAskDuncitMessage>();
    if (!message) return null;
    const [questions, events, actions] = await Promise.all([
      questionsOf([id]),
      AskDuncitAuditModel.find({ message_id: id }).sort({ created_at: 1 }).limit(200).lean<IAskDuncitAudit[]>(),
      askDuncitActions.byIds(message.user_id, message.action_ids ?? []),
    ]);
    return {
      turn: pubTurn(message, questions.get(id)),
      answer: maskSensitiveText(message.content, 8000),
      eval_reason: maskSensitiveText(message.eval_reason, 500),
      feedback_comment: maskSensitiveText(message.feedback?.comment, 1000),
      prompt_tokens: message.prompt_tokens,
      completion_tokens: message.completion_tokens,
      knowledge: (message.knowledge_refs ?? []).map((ref) => ref.title),
      attachments: message.attachments?.length ?? 0,
      tool_calls: (message.tool_calls ?? []).map((call) => ({
        name: call.name,
        title: call.title || call.name,
        risk: call.risk,
        status: call.status,
        duration_ms: call.duration_ms,
        error_code: call.error_code ?? '',
      })),
      trace_context: message.trace?.context ?? [],
      trace_searches: (message.trace?.searches ?? []).map((search) => ({ query: maskSensitiveText(search.query, 200), found: search.found })),
      tools_available: message.trace?.tools_available ?? 0,
      rounds: message.trace?.rounds ?? 0,
      actions: actions.map(pubAction),
      events: events.map(pubAudit),
    };
  },
};
