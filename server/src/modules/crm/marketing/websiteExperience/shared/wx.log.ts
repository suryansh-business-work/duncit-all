import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { WxLogModel, type WxLogDoc } from './wx.models';
import type { WxActor, WxKind, WxSite, WxStatus } from './wx.types';

/** Who did what to a website campaign or occasion, and what changed. Rows are only ever added. */

interface LogInput {
  kind: WxKind;
  entity_id: string;
  entity_name: string;
  action: string;
  actor: WxActor;
  sites?: readonly WxSite[];
  status?: WxStatus | null;
  version?: number | null;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export async function writeLog(input: LogInput): Promise<void> {
  const { actor, ...row } = input;
  await WxLogModel.create({
    ...row,
    sites: [...(row.sites ?? [])],
    actor_id: actor.id,
    actor_name: await auditActorName(actor.id),
    source: actor.via,
  });
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The top-level fields that differ, each as it was and as it is. */
export function changesOf(before: object, after: object): { before: Record<string, unknown>; after: Record<string, unknown> } {
  const was = before as Record<string, unknown>;
  const is = after as Record<string, unknown>;
  const changed = [...new Set([...Object.keys(was), ...Object.keys(is)])].filter((key) => !same(was[key], is[key]));
  return {
    before: Object.fromEntries(changed.map((key) => [key, was[key] ?? null])),
    after: Object.fromEntries(changed.map((key) => [key, is[key] ?? null])),
  };
}

export const LOG_TABLE: TableEntityConfig = {
  searchFields: ['entity_name', 'actor_name', 'action'],
  sortFields: { created_at: 'created_at', action: 'action', actor_name: 'actor_name', entity_name: 'entity_name' },
  filterFields: {
    entity_id: { type: 'string' },
    action: { type: 'enum' },
    source: { type: 'enum' },
    actor_id: { type: 'string' },
    sites: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

const view = (row: WxLogDoc) => ({
  id: String(row._id),
  kind: row.kind,
  entity_id: row.entity_id,
  entity_name: row.entity_name,
  action: row.action,
  actor_id: row.actor_id,
  actor_name: row.actor_name,
  source: row.source,
  sites: row.sites,
  status: row.status,
  version: row.version,
  before_json: JSON.stringify(row.before),
  after_json: JSON.stringify(row.after),
  created_at: new Date(row.created_at).toISOString(),
});

export async function logTable(kind: WxKind, query?: TableQueryInput | null) {
  const { docs, ...page } = await runTableQuery<WxLogDoc>(WxLogModel, { kind }, query, LOG_TABLE);
  return { rows: docs.map(view), ...page };
}
