import { Button, Stack } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import type { DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '../i18n';
import { deliveryActions, DELIVERY_STATUS_COLORS } from '../meeting';
import type { NotetakerDeliveryRow } from '../operations';

const STATUSES: NotetakerDeliveryRow['status'][] = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED'];
const CHANNELS: NotetakerDeliveryRow['channel'][] = ['EMAIL', 'SLACK', 'WHATSAPP'];
const DASH = '—';

export interface DeliveryHandlers {
  onRetry: (row: NotetakerDeliveryRow) => void;
  onCancel: (row: NotetakerDeliveryRow) => void;
  disabled: boolean;
}

/** The Deliveries tab's columns: which rule sent what, to whom, when, how it went, and the two buttons a message allows. */
export function deliveryColumns(t: Translate, { onRetry, onCancel, disabled }: Readonly<DeliveryHandlers>): DuncitColumn<NotetakerDeliveryRow>[] {
  return [
    { field: 'rule_label', headerName: t('notetaker.delivery.col.rule'), flex: 1, minWidth: 160, type: 'text', valueGetter: (row) => row.rule_label || row.rule_id },
    {
      field: 'channel',
      headerName: t('notetaker.delivery.col.channel'),
      width: 130,
      type: 'enum',
      options: CHANNELS.map((value) => ({ value, label: t(`notetaker.delivery.channelOption.${value}`) })),
      valueGetter: (row) => t(`notetaker.delivery.channelOption.${row.channel}`),
    },
    { field: 'target', headerName: t('notetaker.delivery.col.target'), flex: 1, minWidth: 200, type: 'text' },
    { field: 'run_at', headerName: t('notetaker.delivery.col.when'), width: 180, type: 'date', valueGetter: (row) => formatDateTime(row.run_at) },
    {
      field: 'status',
      headerName: t('notetaker.delivery.col.status'),
      width: 150,
      type: 'enum',
      options: STATUSES.map((value) => ({ value, label: t(`notetaker.delivery.status.${value}`) })),
      valueGetter: (row) => t(`notetaker.delivery.status.${row.status}`),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={DELIVERY_STATUS_COLORS} label={t(`notetaker.delivery.status.${row.status}`)} />,
    },
    { field: 'attempts', headerName: t('notetaker.delivery.col.attempts'), width: 90, type: 'number' },
    { field: 'error', headerName: t('notetaker.delivery.col.error'), flex: 1, minWidth: 200, type: 'text', sortable: false, valueGetter: (row) => row.error || DASH },
    {
      field: 'actions',
      headerName: '',
      width: 210,
      type: 'actions',
      cellRenderer: (row) => {
        const allowed = deliveryActions(row.status);
        return (
          <Stack direction="row" spacing={1}>
            {allowed.retry && (
              <Button size="small" disabled={disabled} onClick={() => onRetry(row)}>
                {t('notetaker.delivery.retry')}
              </Button>
            )}
            {allowed.cancel && (
              <Button size="small" color="inherit" disabled={disabled} onClick={() => onCancel(row)}>
                {t('notetaker.delivery.cancel')}
              </Button>
            )}
          </Stack>
        );
      },
    },
  ];
}
