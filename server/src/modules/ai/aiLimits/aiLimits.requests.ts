import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { logs } from '@observability/log';
import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { AiLimitRequestModel, type IAiLimitRequest } from './aiLimits.model';
import { appName, attributionNow } from './aiLimits.attribution';
import { targetsOf } from './aiLimits.counters';
import { stopReason } from './aiLimits.allowance';
import { allowancesFor } from './aiLimits.guard';
import { alertDecided, alertRequested } from './aiLimits.notify';
import { peopleById, type Person } from './aiLimits.rows';
import { addExtra, raiseLimit } from './aiLimits.service';
import { getAiLimitSettings, refuseInput } from './aiLimits.settings';
import { AI_GRANT_MODES, LIMIT_BOUNDS, type AiGrantMode } from './aiLimits.types';

/** Asking for more AI usage, and the admins' answer. */

const bad = (message: string, code: string): GraphQLError => new GraphQLError(message, { extensions: { code } });

/** Mirrors `aiLimitRequestSchema` in @duncit/forms: the bounds every client form enforces. */
const requestSchema = z.object({
  amount_usd: z
    .number({ error: 'Enter an amount in USD' })
    .min(0.01, 'Enter at least 0.01 USD')
    .max(LIMIT_BOUNDS.maxUsd, `The most you can ask for is ${LIMIT_BOUNDS.maxUsd} USD`),
  reason: z
    .string()
    .trim()
    .min(LIMIT_BOUNDS.reasonMin, `Say what you need it for in at least ${LIMIT_BOUNDS.reasonMin} characters`)
    .max(LIMIT_BOUNDS.reasonMax, `The reason can be ${LIMIT_BOUNDS.reasonMax} characters at most`),
});

const decisionSchema = z
  .object({
    approve: z.boolean(),
    amount_usd: z.number().min(0.01, 'Enter at least 0.01 USD').max(LIMIT_BOUNDS.maxUsd).nullish(),
    mode: z.enum(AI_GRANT_MODES).nullish(),
    note: z.string().trim().max(LIMIT_BOUNDS.maxNote, `The note can be ${LIMIT_BOUNDS.maxNote} characters at most`).nullish(),
  })
  .refine((input) => input.approve || Boolean(input.note), { path: ['note'], message: 'Say why it is declined' });

export interface RequestInput {
  amount_usd: number;
  reason: string;
}

export interface DecisionInput {
  approve: boolean;
  amount_usd?: number | null;
  mode?: AiGrantMode | null;
  note?: string | null;
}

const iso = (date: Date | null): string | null => (date ? date.toISOString() : null);

export const requestPub = (doc: IAiLimitRequest, people: ReadonlyMap<string, Person>) => {
  const person = people.get(doc.user_id);
  return {
    id: doc._id.toString(),
    user_id: doc.user_id,
    user_name: person?.name ?? '',
    user_email: person?.email ?? '',
    scope: doc.scope,
    key: doc.key,
    requested_usd: doc.requested_usd,
    reason: doc.reason,
    channel: doc.channel,
    app: doc.app,
    app_name: doc.app ? appName(doc.app) : '',
    limit_usd: doc.limit_usd,
    used_usd: doc.used_usd,
    status: doc.status,
    granted_usd: doc.granted_usd,
    grant_mode: doc.grant_mode,
    decision_note: doc.decision_note,
    decided_by_name: doc.decided_by_name,
    decided_at: iso(doc.decided_at),
    created_at: doc.created_at.toISOString(),
  };
};

/** A duplicate key on the one-pending index: they already have an open request. */
const isDuplicate = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === 11000;

const REQUESTS_TABLE: TableEntityConfig = {
  searchFields: ['reason', 'decision_note', 'decided_by_name', 'app'],
  sortFields: { created_at: 'created_at', status: 'status', requested_usd: 'requested_usd', granted_usd: 'granted_usd', decided_at: 'decided_at', app: 'app' },
  filterFields: {
    status: { type: 'enum' },
    app: { type: 'enum' },
    scope: { type: 'enum' },
    user_id: { type: 'enum' },
    requested_usd: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const aiLimitRequests = {
  /** File a request. It is about whichever allowance stopped them, else their own. */
  async create(raw: RequestInput, user: AuthUser) {
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) refuseInput(parsed.error);
    const settings = await getAiLimitSettings();
    const place = attributionNow(user.id);
    const allowances = await allowancesFor(targetsOf(place), settings);
    const about = allowances.find((allowance) => stopReason(allowance) !== null) ?? allowances[0];
    let doc: IAiLimitRequest;
    try {
      doc = await AiLimitRequestModel.create({
        user_id: user.id,
        scope: about.scope,
        key: about.key,
        requested_usd: parsed.data.amount_usd,
        reason: parsed.data.reason,
        channel: place.channel,
        app: place.app,
        limit_usd: about.limit_usd,
        used_usd: about.used_usd,
      });
    } catch (error) {
      if (isDuplicate(error)) throw bad('You already have a request waiting for an answer', 'CONFLICT');
      throw error;
    }
    logs.server.info('aiLimits', 'request', { user_id: user.id, scope: about.scope, requested_usd: parsed.data.amount_usd });
    alertRequested(doc, settings);
    return requestPub(doc, await peopleById([user.id]));
  },

  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IAiLimitRequest>(AiLimitRequestModel, {}, input, REQUESTS_TABLE);
    const people = await peopleById(docs.map((doc) => doc.user_id));
    return { rows: docs.map((doc) => requestPub(doc, people)), total, page, page_size };
  },

  /**
   * Answer a request, once. The status is claimed first, so two admins pressing
   * Approve together give the extra room one time and the second is told.
   */
  async decide(id: string, raw: DecisionInput, actor: AuthUser) {
    const parsed = decisionSchema.safeParse(raw);
    if (!parsed.success) refuseInput(parsed.error);
    const request = Types.ObjectId.isValid(id) ? await AiLimitRequestModel.findById(id).lean<IAiLimitRequest>() : null;
    if (!request) throw bad('That request was not found', 'NOT_FOUND');
    if (request.user_id === actor.id && !hasRole(actor, ['SUPER_ADMIN'])) throw bad('You cannot answer your own request', 'FORBIDDEN');
    const { approve } = parsed.data;
    const amount = approve ? (parsed.data.amount_usd ?? request.requested_usd) : null;
    const mode = approve ? (parsed.data.mode ?? 'THIS_PERIOD') : null;
    const note = parsed.data.note ?? '';
    const decided = await AiLimitRequestModel.findOneAndUpdate(
      { _id: request._id, status: 'PENDING' },
      {
        $set: {
          status: approve ? 'APPROVED' : 'REJECTED',
          granted_usd: amount,
          grant_mode: mode,
          decision_note: note,
          decided_by_id: actor.id,
          decided_by_name: await auditActorName(actor.id),
          decided_at: new Date(),
        },
      },
      { new: true },
    ).lean<IAiLimitRequest>();
    if (!decided) throw bad('That request was already answered', 'CONFLICT');
    const target = { scope: decided.scope, key: decided.key };
    if (amount !== null) await (mode === 'ALWAYS' ? raiseLimit : addExtra)(target, amount, actor.id, note);
    const settings = await getAiLimitSettings();
    logs.server.info('aiLimits', 'decide', { request: id, approved: approve, user_id: actor.id });
    alertDecided(decided, settings);
    const [allowance] = await allowancesFor([target], settings);
    return {
      request: requestPub(decided, await peopleById([decided.user_id])),
      // Extra dollars do not lift a token limit, and a block stays a block.
      still_stopped: stopReason(allowance) !== null,
    };
  },
};
