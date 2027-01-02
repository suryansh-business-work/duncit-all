import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { UserModel } from '@modules/access/user/user.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import {
  PodAuditLogModel,
  type IPodAuditChange,
  type IPodAuditLog,
  type PodAuditAction,
  type PodAuditRisk,
  type PodAuditSource,
} from './podAudit.model';

/** Pod fields the audit trail diffs — one line per changed field. */
const TRACKED_FIELDS = [
  'pod_title',
  'pod_description',
  'pod_type',
  'pod_amount',
  'pod_mode',
  'pod_date_time',
  'pod_end_date_time',
  'pod_occurrence',
  'no_of_spots',
  'venue_id',
  'venue_slot_id',
  'location_id',
  'host_venue',
  'zone_name',
  'club_id',
  'is_active',
  'venue_approval_status',
  'pod_info',
  'reel_url',
  'pod_hashtag',
  'pod_images_and_videos',
  'pod_hosts_id',
  'smart_incentive_enabled',
  'smart_incentive_pct',
  'free_justification',
  'venue_free_justification',
] as const;

/** "PROMOTIONAL: launch week" — a free justification as one readable line. */
function justificationLine(value: unknown): string {
  const justification = (value ?? {}) as { reason?: string; details?: string };
  return justification.reason ? [justification.reason, justification.details].filter(Boolean).join(': ') : '';
}

/** "Rahul's studio, 12 MG Road" — the host's own venue as one readable line. */
function hostVenueLine(value: unknown): string {
  const venue = (value ?? {}) as { name?: string; address?: string };
  return [venue.name, venue.address].filter(Boolean).join(', ');
}

/** Fields whose raw value is a sub-document, summarised as one line rather than '[object Object]'. */
const OBJECT_FIELD_SUMMARY: Record<string, (value: unknown) => string> = {
  free_justification: justificationLine,
  venue_free_justification: justificationLine,
  host_venue: hostVenueLine,
};

/** Fields whose raw value is an array — summarised rather than stringified, so
 * a media/host edit produces a readable diff instead of '[object Object]'
 * (S6551) and, crucially, is not silently dropped as "nothing changed". */
const ARRAY_FIELD_SUMMARY: Record<string, (items: any[]) => string> = {
  pod_hashtag: (items) => items.map(String).join(', '),
  // Media is compared by the URLs it points at: a swapped image is a change,
  // a re-saved identical gallery is not.
  pod_images_and_videos: (items) => items.map((m) => String(m?.url ?? '')).join(', '),
  pod_hosts_id: (items) => items.map(String).join(', '),
};

export type PodAuditSnapshot = Record<string, string>;

type AuditValue = string | number | boolean | Date | Types.ObjectId | null | undefined;

const asText = (value: AuditValue): string => {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'object' ? (value as { toString(): string }).toString() : String(value);
};

/** Compact string snapshot of the tracked fields of a pod doc. */
export function snapshotPod(doc: any): PodAuditSnapshot {
  const snap: PodAuditSnapshot = {};
  for (const field of TRACKED_FIELDS) {
    const summarise = ARRAY_FIELD_SUMMARY[field];
    const summariseObject = OBJECT_FIELD_SUMMARY[field];
    const value = doc?.[field];
    if (summarise) snap[field] = summarise(Array.isArray(value) ? value : []);
    else if (summariseObject) snap[field] = summariseObject(value);
    else snap[field] = asText(value);
  }
  return snap;
}

/** Field-level diff between two snapshots (empty for a no-op edit). */
export function diffSnapshots(before: PodAuditSnapshot, after: PodAuditSnapshot): IPodAuditChange[] {
  const changes: IPodAuditChange[] = [];
  for (const field of TRACKED_FIELDS) {
    const from = before[field] ?? '';
    const to = after[field] ?? '';
    if (from !== to) changes.push({ field, from, to });
  }
  return changes;
}

const changed = (changes: IPodAuditChange[], field: string) =>
  changes.find((c) => c.field === field);

/**
 * Deterministic risk baseline — always applied, so monitoring stays useful
 * even when the OpenAI key is not configured. The async AI review can raise
 * or refine it, never depend on it.
 */
export function heuristicRisk(action: PodAuditAction, changes: IPodAuditChange[]): PodAuditRisk {
  // A refused edit is always HIGH: someone tried to publish content the
  // guidelines forbid, which is the single thing this trail exists to surface.
  if (action === 'REJECTED') return 'HIGH';
  if (action === 'DELETE') return 'HIGH';
  if (action === 'VENUE_DECLINED') return 'MEDIUM';
  // No scan behind the mark, and the host's payout is priced off attendance.
  if (action === 'ATTENDANCE_FORCED') return 'MEDIUM';
  const amount = changed(changes, 'pod_amount');
  if (amount) {
    const from = Number(amount.from) || 0;
    const to = Number(amount.to) || 0;
    // A big price move (or pricing a free pod) is the classic risky edit.
    if (from === 0 || to === 0 || Math.abs(to - from) > from * 0.5) return 'HIGH';
    return 'MEDIUM';
  }
  if (changed(changes, 'pod_date_time') || changed(changes, 'venue_id') || changed(changes, 'club_id')) {
    return 'MEDIUM';
  }
  if (changed(changes, 'is_active')) return 'MEDIUM';
  return 'LOW';
}

/** One-line deterministic summary used when AI is unavailable. */
export function heuristicSummary(log: Pick<IPodAuditLog, 'action' | 'changes' | 'note'>): string {
  const fields = log.changes.map((c) => c.field).join(', ');
  const base = fields ? `${log.action} touching ${fields}` : log.action;
  return log.note ? `${base} — ${log.note}` : base;
}

/**
 * The {{placeholders}} the audit user turn is filled with. `changes` and
 * `note` carry their own leading newline so the prompt reads correctly when
 * either is absent — the library body cannot express a conditional line break.
 */
function auditPromptVariables(log: IPodAuditLog): Record<string, string> {
  const changes = log.changes.map((c) => `\nChanged ${c.field}: "${c.from}" -> "${c.to}"`);
  return {
    action: log.action,
    source: log.source,
    pod: log.pod_title || String(log.pod_id),
    changes: changes.join(''),
    note: log.note ? `\nNote: ${log.note}` : '',
  };
}

/** Parse the strict-JSON AI verdict; null on any shape mismatch. */
export function parseAiVerdict(content: string): { risk: PodAuditRisk; summary: string } | null {
  try {
    const parsed = JSON.parse(content) as { risk?: unknown; summary?: unknown };
    const risk = typeof parsed.risk === 'string' ? parsed.risk.toUpperCase() : '';
    if (risk !== 'LOW' && risk !== 'MEDIUM' && risk !== 'HIGH') return null;
    return { risk, summary: typeof parsed.summary === 'string' ? parsed.summary.slice(0, 1000) : '' };
  } catch {
    return null;
  }
}

/**
 * Best-effort AI enrichment of a stored entry (same pattern as moderation.ai):
 * no key / HTTP failure / bad JSON all fall back to the heuristic verdict the
 * entry already carries — an AI outage never blocks or degrades auditing.
 */
export async function reviewLogWithAi(log: IPodAuditLog): Promise<void> {
  try {
    const fallbackSummary = log.ai_summary || heuristicSummary(log);
    let risk = log.ai_risk === 'PENDING' ? heuristicRisk(log.action, log.changes) : log.ai_risk;
    let summary = fallbackSummary;
    const [system, user] = await Promise.all([
      resolvePrompt('pod.audit_review'),
      resolvePrompt('pod.audit_review.user', auditPromptVariables(log)),
    ]);
    const res = await openaiChat({
      task: 'moderation.pod_audit',
      detail: log.action,
      model: system.model,
      temperature: 0,
      max_tokens: 200,
      json: true,
      messages: [
        { role: 'system', content: system.content },
        { role: 'user', content: user.content },
      ],
    });
    if (res.ok) {
      const verdict = parseAiVerdict(res.content);
      if (verdict) {
        risk = verdict.risk;
        summary = verdict.summary || fallbackSummary;
      }
    }
    log.ai_risk = risk;
    log.ai_summary = summary;
    log.ai_reviewed_at = new Date();
    await log.save();
  } catch {
    // Swallow everything — enrichment is strictly best-effort.
  }
}

const actorName = async (actorUserId?: string | null): Promise<string> => {
  if (!actorUserId || !Types.ObjectId.isValid(actorUserId)) return '';
  const user = await UserModel.findById(actorUserId)
    .select('profile.first_name profile.last_name auth.email')
    .lean();
  const name = `${(user as any)?.profile?.first_name ?? ''} ${(user as any)?.profile?.last_name ?? ''}`.trim();
  return name || (user as any)?.auth?.email || '';
};

export interface RecordPodAuditInput {
  pod: any;
  action: PodAuditAction;
  source: PodAuditSource;
  actorUserId?: string | null;
  before?: PodAuditSnapshot | null;
  note?: string | null;
  /** Changes to store verbatim instead of diffing the pod. A REJECTED attempt
   * never reached the document, so what was tried can only come from here. */
  changes?: IPodAuditChange[] | null;
}

const toPub = (d: IPodAuditLog) => ({
  id: String(d._id),
  pod_id: String(d.pod_id),
  pod_title: d.pod_title,
  club_id: d.club_id ? String(d.club_id) : null,
  actor_user_id: d.actor_user_id ? String(d.actor_user_id) : null,
  actor_name: d.actor_name,
  source: d.source,
  action: d.action,
  changes: (d.changes ?? []).map((c) => ({ field: c.field, from: c.from, to: c.to })),
  note: d.note ?? '',
  ai_risk: d.ai_risk,
  ai_summary: d.ai_summary ?? '',
  ai_reviewed_at: d.ai_reviewed_at ? d.ai_reviewed_at.toISOString() : null,
  created_at: d.created_at?.toISOString?.() ?? '',
});

/** Allowlists for the shared table engine (podAuditLogsTable — DUNCIT TABLE CONTRACT v1). */
const POD_AUDIT_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['pod_title', 'actor_name', 'ai_summary'],
  sortFields: {
    created_at: 'created_at',
    action: 'action',
    source: 'source',
    ai_risk: 'ai_risk',
    pod_title: 'pod_title',
    ai_summary: 'ai_summary',
  },
  filterFields: {
    pod_title: { type: 'string' },
    ai_summary: { type: 'string' },
    action: { type: 'enum' },
    source: { type: 'enum' },
    ai_risk: { type: 'enum' },
    pod_id: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const podAuditService = {
  /**
   * Append one immutable audit entry (best-effort — a logging failure must
   * never fail the pod mutation). The entry lands instantly with the
   * deterministic risk; the AI review enriches it in the background.
   */
  async record(input: RecordPodAuditInput): Promise<void> {
    try {
      const after = snapshotPod(input.pod);
      const diffed = input.before ? diffSnapshots(input.before, after) : [];
      const changes = input.changes ?? diffed;
      // A no-op save (nothing actually changed) is not an auditable event.
      if (input.before && input.action === 'UPDATE' && changes.length === 0) return;
      const log = await PodAuditLogModel.create({
        pod_id: input.pod._id,
        pod_title: input.pod.pod_title ?? '',
        club_id: input.pod.club_id ?? null,
        actor_user_id:
          input.actorUserId && Types.ObjectId.isValid(input.actorUserId)
            ? new Types.ObjectId(input.actorUserId)
            : null,
        actor_name: await actorName(input.actorUserId),
        source: input.source,
        action: input.action,
        changes,
        note: (input.note ?? '').trim().slice(0, 1000),
        ai_risk: heuristicRisk(input.action, changes),
        ai_summary: heuristicSummary({ action: input.action, changes, note: (input.note ?? '').trim() } as any),
      });
      reviewLogWithAi(log).catch(() => undefined);
    } catch (err) {
      logs.server.error('podAudit', 'record', { error: err, msg: 'record failed' });
    }
  },

  /** Admin: server-side table page over every audit entry. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IPodAuditLog>(
      PodAuditLogModel,
      {},
      input,
      POD_AUDIT_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  /** Club admin: same table scoped to the clubs the actor administers
   * (SUPER_ADMIN sees everything). */
  async tableForClubAdmin(actor: { id: string; roles?: string[] }, input?: TableQueryInput | null) {
    let baseFilter: Record<string, unknown> = {};
    if (!actor.roles?.includes('SUPER_ADMIN')) {
      const clubs = await ClubModel.find({ admin_user_ids: new Types.ObjectId(actor.id) }).select('_id');
      baseFilter = { club_id: { $in: clubs.map((c) => c._id) } };
    }
    const { docs, total, page, page_size } = await runTableQuery<IPodAuditLog>(
      PodAuditLogModel,
      baseFilter,
      input,
      POD_AUDIT_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  /** Full trail of one pod, newest first. */
  async listForPod(podId: string) {
    if (!Types.ObjectId.isValid(podId)) return [];
    const docs = await PodAuditLogModel.find({ pod_id: new Types.ObjectId(podId) })
      // _id (a monotonic ObjectId) breaks created_at ties so rapid same-millisecond
      // events (e.g. CREATE then DELETE) still order newest-first deterministically.
      .sort({ created_at: -1, _id: -1 })
      .limit(200);
    return docs.map(toPub);
  },
};
