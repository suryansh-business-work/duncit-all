import { OpenWaAuditModel, type OpenWaAuditDoc, type OpenWaOutcome } from './openwa.model';

/**
 * Tech › OpenWA › Audit log: every capability run — reads too, since reading a chat is reading
 * someone's messages — with who ran it, from where, on which account and chat, and what happened.
 * The same rows pace writes: the rate limit counts a person's recent writes here, and the daily send
 * cap counts an account's sends, so the limit holds across every server.
 */

export interface AuditEntry {
  user_id: string | null;
  user_name: string;
  via: 'PORTAL' | 'MCP' | 'SYSTEM';
  op: string;
  tool: string | null;
  access: 'READ' | 'WRITE' | 'DESTRUCTIVE';
  account_id: string | null;
  chat_id: string | null;
  outcome: OpenWaOutcome;
  code: string | null;
  http_status: number | null;
  verification: string | null;
  reason: string;
  input_summary: string;
  duration_ms: number;
  is_send: boolean;
}

/** Store one run; answers its id, quoted as evidence. */
export async function recordAudit(entry: AuditEntry): Promise<string> {
  const row = await OpenWaAuditModel.create({ ...entry, at: new Date() });
  return String(row._id);
}

/** Writes and removals by one person since a moment that were not refused before they ran. */
export const writesSince = (userId: string, since: Date): Promise<number> =>
  OpenWaAuditModel.countDocuments({ user_id: userId, access: { $in: ['WRITE', 'DESTRUCTIVE'] }, outcome: { $ne: 'REFUSED' }, at: { $gte: since } });

/** Messages and stories an account sent through OpenWA since a moment. */
export const sendsSince = (accountId: string, since: Date): Promise<number> =>
  OpenWaAuditModel.countDocuments({ account_id: accountId, is_send: true, outcome: 'OK', at: { $gte: since } });

export interface AuditFilter {
  op?: string | null;
  account_id?: string | null;
  chat_id?: string | null;
  user_id?: string | null;
  outcome?: string | null;
  access?: string | null;
  via?: string | null;
  since?: string | null;
  until?: string | null;
}

const PAGE_MAX = 100;

function filterOf(filter: AuditFilter): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  for (const key of ['op', 'account_id', 'chat_id', 'user_id', 'outcome', 'access', 'via'] as const) {
    if (filter[key]) query[key] = filter[key];
  }
  const at: Record<string, Date> = {};
  if (filter.since) at.$gte = new Date(filter.since);
  if (filter.until) at.$lt = new Date(filter.until);
  if (Object.keys(at).length > 0) query.at = at;
  return query;
}

export const toAuditRow = (row: OpenWaAuditDoc) => ({
  id: String(row._id),
  at: new Date(row.at).toISOString(),
  user_id: row.user_id ?? null,
  user_name: row.user_name ?? '',
  via: row.via,
  op: row.op,
  tool: row.tool ?? null,
  access: row.access,
  account_id: row.account_id ?? null,
  chat_id: row.chat_id ?? null,
  outcome: row.outcome,
  code: row.code ?? null,
  http_status: row.http_status ?? null,
  verification: row.verification ?? null,
  reason: row.reason ?? '',
  input_summary: row.input_summary ?? '',
  duration_ms: row.duration_ms ?? 0,
});

export async function listAudit(filter: AuditFilter, page?: number | null, pageSize?: number | null) {
  const size = Math.min(PAGE_MAX, Math.max(1, Math.trunc(pageSize ?? 50)));
  const at = Math.max(1, Math.trunc(page ?? 1));
  const query = filterOf(filter);
  const [rows, total] = await Promise.all([
    OpenWaAuditModel.find(query).sort({ at: -1, _id: -1 }).skip((at - 1) * size).limit(size).lean<OpenWaAuditDoc[]>(),
    OpenWaAuditModel.countDocuments(query),
  ]);
  return { items: rows.map(toAuditRow), total, page: at, page_size: size };
}

/** Drop rows past the retention; answers how many went. */
export async function pruneAudit(retentionDays: number, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
  const { deletedCount } = await OpenWaAuditModel.deleteMany({ at: { $lt: cutoff } });
  return deletedCount ?? 0;
}
