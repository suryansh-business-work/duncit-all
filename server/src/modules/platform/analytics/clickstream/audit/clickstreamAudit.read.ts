import { auditActorName } from '@utils/audit-actor';
import { pageOf } from '../analytics/clickstreamFilter';
import { AUDIT_CATEGORIES, ClickstreamAuditModel } from './clickstreamAudit.model';

/** The audit log as Scheduler & Audit and the MCP tool read it: newest first, a page at a time. */
export async function auditLogs(args: { category?: string | null; actor_id?: string | null; action?: string | null; from?: string | null; to?: string | null; page?: number | null; page_size?: number | null }) {
  const { size, index, skip } = pageOf(args.page, args.page_size);
  const match: Record<string, unknown> = {};
  if (args.category && (AUDIT_CATEGORIES as readonly string[]).includes(args.category)) match.category = args.category;
  if (args.actor_id) match.actor_id = args.actor_id;
  if (args.action) match.action = args.action;
  const range: Record<string, Date> = {};
  if (args.from && !Number.isNaN(Date.parse(args.from))) range.$gte = new Date(args.from);
  if (args.to && !Number.isNaN(Date.parse(args.to))) range.$lt = new Date(args.to);
  if (Object.keys(range).length > 0) match.created_at = range;
  const [rows, total] = await Promise.all([ClickstreamAuditModel.find(match).sort({ created_at: -1 }).skip(skip).limit(size).lean(), ClickstreamAuditModel.countDocuments(match)]);
  const names = new Map<string, string>();
  for (const id of new Set(rows.map((row) => row.actor_id))) names.set(id, id === 'system' ? 'System' : await auditActorName(id));
  return {
    page: index,
    page_size: size,
    total,
    logs: rows.map((row) => ({
      id: String(row._id),
      category: row.category,
      action: row.action,
      outcome: row.outcome,
      actor_kind: row.actor_kind,
      actor_name: names.get(row.actor_id) ?? '',
      reason: row.reason,
      message: row.message,
      scope_json: JSON.stringify(row.scope ?? {}),
      before_json: row.before ? JSON.stringify(row.before) : null,
      after_json: row.after ? JSON.stringify(row.after) : null,
      created_at: row.created_at.toISOString(),
    })),
  };
}
