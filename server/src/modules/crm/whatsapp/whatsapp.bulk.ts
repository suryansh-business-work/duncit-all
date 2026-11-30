import type { Model } from 'mongoose';

interface BulkUpdate {
  filter: Record<string, unknown>;
  update: Record<string, unknown>;
  upsert?: boolean;
}
export type BulkOp = { updateOne: BulkUpdate } | { updateMany: BulkUpdate };

/** The rows in batches of `size`, in their order. */
export const inBatches = <T>(rows: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size));

/**
 * One bulk write of updates built in code. Mongoose's own operation type is derived from the schema
 * and refuses dotted paths and nullable filters that MongoDB takes, so the operations are typed here.
 */
export async function bulkUpdate(model: unknown, ops: BulkOp[], options: { ordered: boolean }) {
  if (ops.length === 0) return { upsertedCount: 0, upsertedIds: {} as Record<string, unknown> };
  const res = await (model as Model<Record<string, unknown>>).bulkWrite(ops as Parameters<Model<Record<string, unknown>>['bulkWrite']>[0], options);
  return { upsertedCount: res.upsertedCount ?? 0, upsertedIds: (res.upsertedIds ?? {}) as Record<string, unknown> };
}
