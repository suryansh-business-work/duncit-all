import { csvCell } from '@modules/platform/simulator/events/simulatorEvent.service';
import { AppEventModel } from '../../appEvent.model';
import { toClickstreamEvent } from '../analytics/clickstreamActivity';
import { clickstreamEventMatch, type ClickstreamScope } from '../analytics/clickstreamFilter';

/**
 * Export Data: events matching a filter as CSV or JSON, answered directly and
 * never written to disk, capped at 10,000 rows. Person ids are left out unless
 * the export is about one person (who the caller was cleared to look at).
 * Formula-looking cells are neutralized so a CSV opened in a spreadsheet can
 * never run anything.
 */

const MAX_ROWS = 10_000;
const COLUMNS = ['occurred_at', 'event_name', 'category', 'platform', 'app_version', 'screen_name', 'component_id', 'component_type', 'label', 'duration_ms', 'x', 'y', 'scroll_depth', 'entity_type', 'entity_id', 'action_status', 'error_code', 'session_id'] as const;

export async function exportEvents(scope: ClickstreamScope, format: 'CSV' | 'JSON', limit = MAX_ROWS) {
  const rows = await AppEventModel.find(clickstreamEventMatch(scope)).sort({ occurred_at: -1 }).limit(Math.min(Math.max(limit, 1), MAX_ROWS)).lean();
  const events = rows.map((row) => toClickstreamEvent(row));
  const withPerson = Boolean(scope.input.user_id);
  const columns = withPerson ? [...COLUMNS, 'user_id' as const] : COLUMNS;
  const body = format === 'CSV'
    ? [columns.join(','), ...events.map((event) => columns.map((column) => csvCell((event as Record<string, unknown>)[column])).join(','))].join('\n')
    : JSON.stringify(events.map((event) => Object.fromEntries(columns.map((column) => [column, (event as Record<string, unknown>)[column] ?? null]))));
  return { format, rows: events.length, truncated: rows.length >= MAX_ROWS, content: body };
}
