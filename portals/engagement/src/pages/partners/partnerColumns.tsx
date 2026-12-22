import { Chip, Stack, Typography } from '@mui/material';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import { PlatformIcons, type PlatformText } from '@duncit/ui';
import type { useTranslation } from '@duncit/shell';
import { PARTNER_KINDS, type EngagementPartner } from '../../lib/queries';
import type { EngagementFormat } from '../../lib/format';
import { KIND_LABEL } from '../../lib/labels';

type Translate = ReturnType<typeof useTranslation>['t'];
type Col = DuncitColumn<EngagementPartner>;

/** A count column the server sorts and filters on; hidden ones stay in the column menu. */
const count = (field: keyof EngagementPartner, headerName: string, format: EngagementFormat, hide = false): Col => ({
  field,
  headerName,
  type: 'number',
  width: 120,
  hide,
  valueGetter: (row) => format.count(Number(row[field])),
});

/**
 * Every number the snapshot keeps is a column, so the desk can sort and filter
 * on pods, sales, clickstream, issues and calls alike. The common ones show;
 * the rest wait in the column menu.
 */
export function partnerColumns(t: Translate, format: EngagementFormat, platforms: PlatformText): Col[] {
  const date = (field: keyof EngagementPartner, headerName: string, hide = false): Col =>
    dateColumn<EngagementPartner>({ field, headerName, hide, width: 150, formatDate: (value) => format.date(value.toISOString()) });
  return [
    {
      field: 'name',
      headerName: t('engagement.col.name'),
      type: 'text',
      minWidth: 220,
      flex: 1,
      cellRenderer: (row) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
            {row.name}
          </Typography>
          {row.inactive && <Chip size="small" color="error" variant="outlined" label={t('engagement.partners.inactiveChip')} />}
        </Stack>
      ),
    },
    {
      field: 'kind',
      headerName: t('engagement.col.kind'),
      type: 'enum',
      width: 140,
      options: PARTNER_KINDS.map((kind) => ({ value: kind, label: t(KIND_LABEL[kind]) })),
      valueGetter: (row) => t(KIND_LABEL[row.kind]),
    },
    { field: 'ref_no', headerName: t('engagement.col.refNo'), type: 'text', width: 130, hide: true },
    { field: 'phone', headerName: t('engagement.col.phone'), type: 'text', width: 150 },
    { field: 'email', headerName: t('engagement.col.email'), type: 'text', width: 200, hide: true },
    { field: 'city', headerName: t('engagement.col.city'), type: 'text', width: 130 },
    { field: 'is_active', headerName: t('engagement.col.active'), type: 'boolean', width: 110, hide: true },
    date('onboarded_at', t('engagement.col.onboarded'), true),
    count('pods_total', t('engagement.col.podsTotal'), format),
    count('pods_conducted', t('engagement.col.podsConducted'), format),
    count('pods_upcoming', t('engagement.col.podsUpcoming'), format, true),
    count('pods_last_30d', t('engagement.col.podsLast30'), format),
    date('last_pod_at', t('engagement.col.lastPod')),
    date('next_pod_at', t('engagement.col.nextPod'), true),
    count('clubs_count', t('engagement.col.clubs'), format, true),
    count('units_sold', t('engagement.col.unitsSold'), format),
    count('orders_count', t('engagement.col.orders'), format, true),
    { field: 'revenue', headerName: t('engagement.col.revenue'), type: 'number', width: 130, hide: true, valueGetter: (row) => format.money(row.revenue) },
    date('last_sale_at', t('engagement.col.lastSale'), true),
    date('last_seen_at', t('engagement.col.lastSeen'), true),
    {
      field: 'platforms',
      headerName: t('engagement.col.platforms'),
      type: 'enum',
      width: 140,
      hide: true,
      options: platforms.options,
      cellRenderer: (row) => <PlatformIcons platforms={row.platforms} />,
    },
    count('events_30d', t('engagement.col.events30'), format),
    count('sessions_30d', t('engagement.col.sessions30'), format, true),
    date('last_event_at', t('engagement.col.lastEvent'), true),
    count('errors_30d', t('engagement.col.errors30'), format),
    count('open_tickets', t('engagement.col.openTickets'), format),
    count('tickets_total', t('engagement.col.ticketsTotal'), format, true),
    count('reports_total', t('engagement.col.reports'), format, true),
    count('calls_count', t('engagement.col.calls'), format),
    date('last_contacted_at', t('engagement.col.lastContacted')),
    date('last_activity_at', t('engagement.col.lastActivity')),
  ];
}
