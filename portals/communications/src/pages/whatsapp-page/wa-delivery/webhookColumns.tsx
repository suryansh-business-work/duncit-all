import type { AisensyWebhookLogFilter, AisensyWebhookResult, QueryAisensyWebhookLogsArgs } from '@duncit/gql-types';
import { StatusChip } from '@duncit/ui';
import { EM_DASH, dateColumn, type DuncitColumn, type TableFilterValue, type TableQueryState } from '@duncit/table';
import {
  DELIVERY_COLORS,
  PROCESSING_COLORS,
  PROCESSING_KEYS,
  STATE_KEYS,
  WEBHOOK_RESULT_KEYS,
  labelOf,
  optionsOf,
  type Translate,
} from './deliveryHelpers';
import type { WebhookRow } from './queries';

const RESULT_COLORS = { ACCEPTED: 'success', REJECTED: 'error' } as const;

/**
 * The webhook log is read page by page, newest first, with its own filter
 * (result, processing, event, a date range and an exact id). Only those
 * columns filter; nothing sorts, because the server always answers newest first.
 */
export function webhookColumns(t: Translate): DuncitColumn<WebhookRow>[] {
  return [
    { ...dateColumn<WebhookRow>({ field: 'at', headerName: t('waDelivery.webhook.when'), width: 165 }), sortable: false },
    { field: 'event', headerName: t('waDelivery.webhook.event'), minWidth: 170, type: 'text', sortable: false, valueGetter: (row) => row.event || EM_DASH },
    {
      field: 'result',
      headerName: t('waDelivery.webhook.result'),
      width: 120,
      type: 'enum',
      options: optionsOf(t, WEBHOOK_RESULT_KEYS),
      sortable: false,
      valueGetter: (row) => labelOf(t, WEBHOOK_RESULT_KEYS, row.result),
      cellRenderer: (row) => <StatusChip status={row.result} colorMap={RESULT_COLORS} label={labelOf(t, WEBHOOK_RESULT_KEYS, row.result)} />,
    },
    {
      field: 'processing_status',
      headerName: t('waDelivery.webhook.processing'),
      width: 130,
      type: 'enum',
      options: optionsOf(t, PROCESSING_KEYS),
      sortable: false,
      valueGetter: (row) => labelOf(t, PROCESSING_KEYS, row.processing_status) || EM_DASH,
      cellRenderer: (row) =>
        row.processing_status ? (
          <StatusChip status={row.processing_status} colorMap={PROCESSING_COLORS} label={labelOf(t, PROCESSING_KEYS, row.processing_status)} />
        ) : (
          EM_DASH
        ),
    },
    {
      field: 'delivery_state',
      headerName: t('waDelivery.webhook.state'),
      width: 120,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => labelOf(t, STATE_KEYS, row.delivery_state) || EM_DASH,
      cellRenderer: (row) =>
        row.delivery_state ? <StatusChip status={row.delivery_state} colorMap={DELIVERY_COLORS} label={labelOf(t, STATE_KEYS, row.delivery_state)} /> : EM_DASH,
    },
    {
      field: 'matched_id',
      headerName: t('waDelivery.webhook.matched'),
      minWidth: 160,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => (row.matched_id ? `${row.matched_kind} ${row.matched_id}` : EM_DASH),
    },
    {
      field: 'error',
      headerName: t('waDelivery.webhook.error'),
      minWidth: 200,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => [row.reason, row.error, row.failure_reason].filter(Boolean).join(' · ') || EM_DASH,
    },
    { field: 'replay_count', headerName: t('waDelivery.webhook.replays'), width: 90, type: 'number', sortable: false, filterable: false, valueGetter: (row) => row.replay_count },
  ];
}

const first = (filter: TableFilterValue) => filter.value ?? filter.values?.[0];
const isResult = (value?: string): value is AisensyWebhookResult => value === 'ACCEPTED' || value === 'REJECTED';

/** The date filter as a from/to pair: a range, or one open end. */
function dateRange(entry: TableFilterValue): { from?: string; to?: string } {
  if (entry.op === 'between') return { from: entry.values?.[0] || undefined, to: entry.values?.[1] || undefined };
  if (entry.op === 'gte') return { from: entry.value };
  if (entry.op === 'lte') return { to: entry.value };
  return {};
}

/** The table's query as the webhook log's own filter and page. */
export function webhookVariables(query: TableQueryState): QueryAisensyWebhookLogsArgs {
  const filter: AisensyWebhookLogFilter = { search: query.search.trim() || undefined };
  for (const entry of query.filters) {
    if (entry.field === 'at') Object.assign(filter, dateRange(entry));
    if (entry.field === 'processing_status') filter.processing_status = first(entry);
    if (entry.field === 'event') filter.event = first(entry);
    if (entry.field === 'result') {
      const value = first(entry);
      filter.result = isResult(value) ? value : undefined;
    }
  }
  return { filter, page: query.page, page_size: query.pageSize };
}
