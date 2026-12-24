import { createHash } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { Schema, model, Types, type Document } from 'mongoose';
import { ASK_RATE_LIMIT, ASK_RATE_WINDOW_MS, AUDIT_KEEP_SECONDS } from './learningAsk.constants';

/**
 * The record of every question put to Ask AI, and the rate limit counted from it.
 *
 * A row holds a short hash and the length of the question, never its words:
 * what someone asked is theirs, and an audit trail that copied it would be the
 * place it leaked from. The row is written BEFORE the model is called, so the
 * count includes the question being asked and two at once cannot both slip
 * under the limit; it is finished (answered, not covered, error …) afterwards.
 *
 * Indexes (also in the schema below):
 *   { user_id, created_at -1 } — the rate limit's window
 *   { created_at } with a lifetime — rows leave on their own
 */

export const ASK_OUTCOMES = ['pending', 'answered', 'not_covered', 'error', 'blocked', 'forbidden', 'rate_limited'] as const;
export type AskOutcome = (typeof ASK_OUTCOMES)[number];

/** The outcomes that used up one of the person's questions: refusals before any work do not. */
const COUNTED: readonly AskOutcome[] = ['pending', 'answered', 'not_covered', 'error', 'blocked'];

export interface ILearningAiAudit extends Document {
  user_id: Types.ObjectId | null;
  scope: string;
  question_hash: string;
  question_length: number;
  language: string;
  outcome: AskOutcome;
  code: string;
  source_count: number;
  /** The AI model that answered (not `model`: a mongoose Document already has one). */
  model_key: string;
  total_tokens: number;
  created_at: Date;
}

const auditSchema = new Schema<ILearningAiAudit>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    scope: { type: String, default: 'all' },
    question_hash: { type: String, default: '' },
    question_length: { type: Number, default: 0 },
    language: { type: String, default: 'en' },
    outcome: { type: String, enum: ASK_OUTCOMES, default: 'pending' },
    code: { type: String, default: '' },
    source_count: { type: Number, default: 0 },
    model_key: { type: String, default: '' },
    total_tokens: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
auditSchema.index({ user_id: 1, created_at: -1 });
auditSchema.index({ created_at: 1 }, { expireAfterSeconds: AUDIT_KEEP_SECONDS });

export const LearningAiAuditModel = model<ILearningAiAudit>('LearningAiAudit', auditSchema);

/** A short, stable fingerprint of a question: enough to see a repeat, not to read it. */
export const fingerprint = (question: string): string => createHash('sha256').update(question).digest('hex').slice(0, 16);

export interface AuditEntry {
  userId: string;
  scope: string;
  question: string;
  language: string;
}

const rowOf = (entry: AuditEntry, outcome: AskOutcome, code = '') => ({
  user_id: Types.ObjectId.isValid(entry.userId) ? new Types.ObjectId(entry.userId) : null,
  scope: entry.scope,
  question_hash: fingerprint(entry.question),
  question_length: entry.question.length,
  language: entry.language,
  outcome,
  code,
});

/** Notes a refusal that cost nothing (the person may not ask this). */
export async function auditRefusal(entry: AuditEntry, code: string): Promise<void> {
  await LearningAiAuditModel.create(rowOf(entry, 'forbidden', code));
}

/**
 * Takes one of the person's questions. Past the limit it refuses with the
 * wait, in words for the person, and the refused attempt does not count.
 */
export async function reserveAsk(entry: AuditEntry, now = Date.now()): Promise<Types.ObjectId> {
  const row = await LearningAiAuditModel.create(rowOf(entry, 'pending'));
  const used = await LearningAiAuditModel.countDocuments({
    user_id: row.user_id,
    outcome: { $in: COUNTED },
    created_at: { $gte: new Date(now - ASK_RATE_WINDOW_MS) },
  });
  if (used > ASK_RATE_LIMIT) {
    await LearningAiAuditModel.updateOne({ _id: row._id }, { $set: { outcome: 'rate_limited' } });
    const minutes = Math.round(ASK_RATE_WINDOW_MS / 60_000);
    throw new GraphQLError(`You have asked ${ASK_RATE_LIMIT} questions in the last ${minutes} minutes. Please wait a few minutes and ask again.`, {
      extensions: { code: 'RATE_LIMITED', retry_after_s: Math.round(ASK_RATE_WINDOW_MS / 1000) },
    });
  }
  return row._id;
}

export interface AskFinish {
  outcome: Exclude<AskOutcome, 'pending' | 'forbidden' | 'rate_limited'>;
  code?: string;
  source_count?: number;
  model_key?: string;
  total_tokens?: number;
}

/** Closes the row reserved for a question with how it went. */
export async function finishAsk(id: Types.ObjectId, finish: AskFinish): Promise<void> {
  await LearningAiAuditModel.updateOne({ _id: id }, { $set: finish });
}
