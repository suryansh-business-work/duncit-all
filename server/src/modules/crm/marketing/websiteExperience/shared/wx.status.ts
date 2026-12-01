import type { TableQueryInput } from '@utils/table-query';
import { statusFilter } from './wx.schedule';
import { WX_STATUSES, type WxStatus } from './wx.types';

const isStatus = (value: unknown): value is WxStatus => (WX_STATUSES as readonly unknown[]).includes(value);

/** The status is worked out from the clock, so a table's filter on it is turned into the rule behind it. */
export function statusCondition(query: TableQueryInput | null | undefined, now: Date): Record<string, unknown> {
  const filter = query?.filters?.find((one) => one.field === 'status');
  if (!filter) return {};
  const asked = [filter.value, ...(filter.values ?? [])].filter(isStatus);
  if (asked.length === 0) return {};
  const rules = asked.map((status) => statusFilter(status, now));
  return filter.op === 'ne' ? { $nor: rules } : { $or: rules };
}

export type StatusCounts = Record<'draft' | 'scheduled' | 'active' | 'paused' | 'expired' | 'archived', number>;

/** How many of each status, worked out with the same rule the pages show. */
export function countStatuses(statuses: readonly WxStatus[]): StatusCounts {
  const counts: StatusCounts = { draft: 0, scheduled: 0, active: 0, paused: 0, expired: 0, archived: 0 };
  for (const status of statuses) counts[status.toLowerCase() as keyof StatusCounts] += 1;
  return counts;
}
