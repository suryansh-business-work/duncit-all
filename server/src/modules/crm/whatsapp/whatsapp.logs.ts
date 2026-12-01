import { inspect } from 'node:util';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import {
  WaGatewayLogModel,
  type WaGatewayLogDoc,
  type WaLogAction,
  type WaLogLevel,
} from './whatsapp.model.ops';

/**
 * The gateway log: every error and warning the OpenWA gateway, the linked session or a send raised,
 * one row per open problem (repeats raise its count), with what a person can do about it.
 */
const KEY = 'default';
const DETAIL_MAX = 2_000;

const LOG_TABLE: TableEntityConfig = {
  searchFields: ['message', 'code', 'detail', 'source'],
  sortFields: { level: 'level', source: 'source', code: 'code', count: 'count', first_at: 'first_at', last_at: 'last_at' },
  filterFields: {
    level: { type: 'enum' },
    source: { type: 'enum' },
    code: { type: 'string' },
    message: { type: 'string' },
    action: { type: 'enum' },
    count: { type: 'number' },
    first_at: { type: 'date' },
    last_at: { type: 'date' },
  },
  defaultSort: { last_at: -1 },
};

export interface WaLogInput {
  level: WaLogLevel;
  source: 'session' | 'send' | 'extraction' | 'messages' | 'broadcast' | 'gateway';
  code: string;
  message: string;
  detail?: string;
  action?: WaLogAction;
  /** The account the problem is about; left out for the first one, or the gateway itself. */
  account?: string | null;
  /** What makes two reports the same problem; the code and source when left out. */
  key?: string;
}

/** The first account's problems carry no account, as they did when it was the only one. */
const accountOf = (account: string | null | undefined): string | null => (account && account !== KEY ? account : null);

/** Work a request starts and does not wait for; a failure nobody else catches is logged. */
export function inBackground(work: Promise<unknown>, operation: string): void {
  work.catch((error: unknown) => logs.server.error('crm.whatsapp', operation, { error }));
}

/** The readable parts of an unknown error. */
export function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return error === null || error === undefined ? '' : inspect(error);
}

/** What a gateway error means, and what to do about it. */
export function classifyGatewayError(error: unknown): Pick<WaLogInput, 'code' | 'action' | 'level'> {
  const text = errorText(error);
  if (/SEND_PACING_LIMITED|\(429\)/.test(text)) return { code: 'RATE_LIMITED', action: 'WAIT', level: 'WARNING' };
  if (/\((401|403)\)/.test(text)) return { code: 'KEY_REFUSED', action: 'CHECK_GATEWAY', level: 'ERROR' };
  if (/restrict|tos_block|banned/i.test(text)) return { code: 'ACCOUNT_RESTRICTED', action: 'PAUSE_SENDING', level: 'ERROR' };
  if (/not registered|no lid|not on whatsapp|recipient/i.test(text)) return { code: 'NUMBER_UNREACHABLE', action: 'CHECK_NUMBER', level: 'WARNING' };
  if (/\(409\)|not ready|not active|not started|logged out/i.test(text)) return { code: 'SESSION_NOT_READY', action: 'RECONNECT', level: 'ERROR' };
  if (/\(50[34]\)|timed? ?out|timeout|did not answer/i.test(text)) return { code: 'GATEWAY_TIMEOUT', action: 'RECONNECT', level: 'WARNING' };
  if (/could not be reached|fetch failed|ECONN|ENOTFOUND/i.test(text)) return { code: 'GATEWAY_UNREACHABLE', action: 'CHECK_GATEWAY', level: 'ERROR' };
  return { code: 'GATEWAY_ERROR', action: 'NONE', level: 'ERROR' };
}

const toLog = (doc: WaGatewayLogDoc) => ({
  id: String(doc._id),
  level: doc.level,
  source: doc.source,
  code: doc.code,
  account_id: doc.account_key ?? null,
  message: doc.message,
  detail: doc.detail,
  action: doc.action,
  count: doc.count,
  first_at: new Date(doc.first_at).toISOString(),
  last_at: new Date(doc.last_at).toISOString(),
  ai_advice: doc.ai_advice ?? null,
  resolved_at: doc.resolved_at ? new Date(doc.resolved_at).toISOString() : null,
  resolved_by_name: doc.resolved_by_name || null,
  resolved_note: doc.resolved_note || null,
});

/** The Open filter is a date in storage, so it is lifted out of the table query. */
function splitOpenFilter(input: TableQueryInput): { input: TableQueryInput; base: Record<string, unknown> } {
  const filters = input.filters ?? [];
  const open = filters.find((filter) => filter.field === 'is_open');
  const rest = { ...input, filters: filters.filter((filter) => filter.field !== 'is_open') };
  if (!open) return { input: rest, base: {} };
  return { input: rest, base: { resolved_at: open.op === 'is_true' ? null : { $ne: null } } };
}

export const waLogs = {
  /** Record a problem. Never throws: a log that cannot be written must not break what it reports on. */
  async add(entry: WaLogInput): Promise<void> {
    const account = accountOf(entry.account);
    const fingerprint = [entry.source, entry.code, entry.key ?? '', ...(account ? [account] : [])].join(':');
    const now = new Date();
    try {
      await WaGatewayLogModel.updateOne(
        { connection_key: KEY, fingerprint, resolved_at: null },
        {
          $set: {
            level: entry.level,
            source: entry.source,
            code: entry.code,
            account_key: account,
            message: entry.message,
            detail: (entry.detail ?? '').slice(0, DETAIL_MAX),
            action: entry.action ?? 'NONE',
            last_at: now,
          },
          $setOnInsert: { first_at: now },
          $inc: { count: 1 },
        },
        // The schema default would collide with $inc on the first insert.
        { upsert: true, setDefaultsOnInsert: false }
      );
    } catch (error) {
      logs.server.warn('crm.whatsapp', 'gatewayLog', { error });
    }
  },

  /** Record a failed gateway call under what its error means. */
  async error(source: WaLogInput['source'], error: unknown, message: string, key?: string, account?: string | null): Promise<void> {
    logs.server.warn('crm.whatsapp', source, { error });
    await waLogs.add({ source, message, detail: errorText(error), key, account, ...classifyGatewayError(error) });
  },

  /** Record something a person did to an account (linked it, logged it out). Nothing is left to handle. */
  async event(code: string, message: string, detail: string, by: { id: string; name: string }): Promise<void> {
    const now = new Date();
    await WaGatewayLogModel.create({
      connection_key: KEY,
      level: 'INFO',
      source: 'session',
      code,
      message,
      detail,
      fingerprint: `session:${code}:${now.getTime()}`,
      resolved_at: now,
      resolved_by: by.id,
      resolved_by_name: by.name,
    });
  },

  async list(input: TableQueryInput | null | undefined) {
    const split = splitOpenFilter(input ?? {});
    const page = await runTableQuery<WaGatewayLogDoc>(
      WaGatewayLogModel,
      { connection_key: KEY, ...split.base },
      split.input,
      LOG_TABLE
    );
    return { items: page.docs.map(toLog), total: page.total, page: page.page, page_size: page.page_size };
  },

  async summary() {
    const open = { connection_key: KEY, resolved_at: null };
    const [open_errors, open_warnings, last] = await Promise.all([
      WaGatewayLogModel.countDocuments({ ...open, level: 'ERROR' }),
      WaGatewayLogModel.countDocuments({ ...open, level: 'WARNING' }),
      WaGatewayLogModel.findOne({ ...open, level: 'ERROR' }).sort({ last_at: -1 }).select('last_at').lean(),
    ]);
    return { open_errors, open_warnings, last_error_at: last ? new Date(last.last_at).toISOString() : null };
  },

  async resolve(ids: string[], note: string | null | undefined, by: { id: string; name: string }): Promise<number> {
    if (ids.length === 0) return 0;
    const res = await WaGatewayLogModel.updateMany(
      { _id: { $in: ids }, connection_key: KEY, resolved_at: null },
      { $set: { resolved_at: new Date(), resolved_by: by.id, resolved_by_name: by.name, resolved_note: (note ?? '').slice(0, 500) } }
    );
    return res.modifiedCount;
  },

  /** Close every open log of a code about one account, e.g. once its session is connected again. */
  async autoResolve(codes: string[], account?: string | null): Promise<void> {
    await WaGatewayLogModel.updateMany(
      { connection_key: KEY, code: { $in: codes }, account_key: accountOf(account), resolved_at: null },
      { $set: { resolved_at: new Date(), resolved_note: 'AUTO' } }
    );
  },

  async get(id: string): Promise<WaGatewayLogDoc> {
    const doc = await WaGatewayLogModel.findOne({ _id: id, connection_key: KEY }).lean<WaGatewayLogDoc>();
    if (!doc) throw new GraphQLError('This log is no longer here.', { extensions: { code: 'NOT_FOUND' } });
    return doc;
  },

  async saveAdvice(id: string, advice: string) {
    const doc = await WaGatewayLogModel.findOneAndUpdate(
      { _id: id, connection_key: KEY },
      { $set: { ai_advice: advice } },
      { returnDocument: 'after' }
    ).lean<WaGatewayLogDoc>();
    if (!doc) throw new GraphQLError('This log is no longer here.', { extensions: { code: 'NOT_FOUND' } });
    return toLog(doc);
  },
};
