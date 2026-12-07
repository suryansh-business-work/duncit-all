import { Chip } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';
import { DuncitButton } from '@duncit/buttons';

import type { Translate } from '../i18n';
import { DELIVERY_CHANNELS, DELIVERY_STATUSES, deliveryChannelLabel, deliveryStatusLabel, eventLabel, statusTone } from '../labels';
import type { Delivery } from '../types';

interface Deps {
  t: Translate;
  formatDateTime: (iso: string) => string;
  events: readonly string[];
  onRetry: (row: Delivery) => Promise<void>;
}

/** The deliveries table's columns — every filter and sort is one onboardingDeliveriesTable allows. */
export function deliveryColumns({ t, formatDateTime, events, onRetry }: Deps): DuncitColumn<Delivery>[] {
  const ns = 'onboardingIntegrations.deliveries';
  return [
    { field: 'created_at', headerName: t(`${ns}.when`), type: 'date', minWidth: 170, valueGetter: (row) => (row.created_at ? formatDateTime(row.created_at) : '') },
    {
      field: 'channel',
      headerName: t(`${ns}.channel`),
      type: 'enum',
      options: DELIVERY_CHANNELS.map((value) => ({ value, label: deliveryChannelLabel(t, value) })),
      minWidth: 110,
      valueGetter: (row) => deliveryChannelLabel(t, row.channel),
    },
    {
      field: 'event',
      headerName: t(`${ns}.event`),
      type: 'enum',
      options: events.map((value) => ({ value, label: eventLabel(t, value) })),
      minWidth: 180,
      valueGetter: (row) => eventLabel(t, row.event),
    },
    {
      field: 'status',
      headerName: t(`${ns}.status`),
      type: 'enum',
      options: DELIVERY_STATUSES.map((value) => ({ value, label: deliveryStatusLabel(t, value) })),
      minWidth: 120,
      valueGetter: (row) => deliveryStatusLabel(t, row.status),
      cellRenderer: (row) => <Chip size="small" color={statusTone(row.status)} label={deliveryStatusLabel(t, row.status)} />,
    },
    { field: 'attempts', headerName: t(`${ns}.attempts`), type: 'number', minWidth: 90, filterable: false, valueGetter: (row) => row.attempts },
    { field: 'last_error', headerName: t(`${ns}.error`), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false, valueGetter: (row) => row.last_error },
    {
      field: 'actions',
      headerName: '',
      type: 'actions',
      width: 110,
      cellRenderer: (row) =>
        row.status === 'SUCCESS' ? null : (
          <DuncitButton size="small" onClick={() => onRetry(row)} data-testid={`retry-${row.id}`}>
            {t(`${ns}.retry`)}
          </DuncitButton>
        ),
    },
  ];
}
