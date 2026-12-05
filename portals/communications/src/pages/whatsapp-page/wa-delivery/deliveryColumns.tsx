import { Box, Tooltip, Typography } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { EM_DASH, dateColumn, type DuncitColumn } from '@duncit/table';
import { WA_CATEGORY_OPTIONS, categoryLabel, waMoney } from '../helpers';
import { DELIVERY_COLORS, STATE_KEYS, labelOf, optionsOf, type Translate } from './deliveryHelpers';
import type { DeliveryRow } from './queries';

const PROVIDER_OPTIONS = [
  { value: 'AISENSY', label: 'AiSensy' },
  { value: 'OPENWA', label: 'OpenWA' },
];

/** The failure text is the answer on a failed row and blank on any other. */
function FailureCell({ row }: Readonly<{ row: DeliveryRow }>) {
  if (!row.failure_reason && !row.failure_code) return <>{EM_DASH}</>;
  const text = [row.failure_code, row.failure_reason].filter(Boolean).join(' · ');
  return (
    <Tooltip title={text}>
      <Typography variant="body2" sx={{ whiteSpace: 'normal', lineHeight: 1.35 }}>
        {text}
      </Typography>
    </Tooltip>
  );
}

function RecipientCell({ row }: Readonly<{ row: DeliveryRow }>) {
  return (
    <Box>
      <Typography variant="body2" noWrap>
        {row.recipient_name || EM_DASH}
      </Typography>
      <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
        {row.phone || EM_DASH}
      </Typography>
    </Box>
  );
}

/**
 * The unified log's columns. Delivery is where the message really is;
 * "Record says" is the send record's own word, kept beside it so a SENT
 * that never arrived is visible at a glance.
 */
export function deliveryColumns(t: Translate, currency: string): DuncitColumn<DeliveryRow>[] {
  return [
    dateColumn<DeliveryRow>({ field: 'created_at', headerName: t('waDelivery.column.when'), width: 165 }),
    {
      field: 'delivery_status',
      headerName: t('waDelivery.column.deliveryStatus'),
      width: 130,
      type: 'enum',
      options: optionsOf(t, STATE_KEYS),
      valueGetter: (row) => labelOf(t, STATE_KEYS, row.delivery_status),
      cellRenderer: (row) => (
        <StatusChip status={row.delivery_status} colorMap={DELIVERY_COLORS} label={labelOf(t, STATE_KEYS, row.delivery_status)} />
      ),
    },
    {
      field: 'phone',
      headerName: t('waDelivery.column.recipient'),
      minWidth: 180,
      flex: 1,
      type: 'text',
      valueGetter: (row) => [row.recipient_name, row.phone].filter(Boolean).join(' ') || EM_DASH,
      cellRenderer: (row) => <RecipientCell row={row} />,
    },
    { field: 'campaign', headerName: t('waDelivery.column.campaign'), minWidth: 170, type: 'text', valueGetter: (row) => row.campaign || EM_DASH },
    { field: 'template', headerName: t('waDelivery.column.template'), minWidth: 170, type: 'text', valueGetter: (row) => row.template || EM_DASH },
    {
      field: 'failure_reason',
      headerName: t('waDelivery.column.failure'),
      minWidth: 220,
      type: 'text',
      valueGetter: (row) => [row.failure_code, row.failure_reason].filter(Boolean).join(' · ') || EM_DASH,
      cellRenderer: (row) => <FailureCell row={row} />,
    },
    {
      field: 'message_status',
      headerName: t('waDelivery.column.messageStatus'),
      width: 120,
      type: 'text',
      valueGetter: (row) => row.message_status || EM_DASH,
    },
    {
      field: 'category',
      headerName: t('waDelivery.column.category'),
      width: 140,
      type: 'enum',
      options: WA_CATEGORY_OPTIONS,
      valueGetter: (row) => categoryLabel(row.category),
    },
    { field: 'source', headerName: t('waDelivery.column.source'), width: 120, type: 'text', valueGetter: (row) => row.source || EM_DASH },
    {
      field: 'provider',
      headerName: t('waDelivery.column.provider'),
      width: 110,
      type: 'enum',
      options: PROVIDER_OPTIONS,
      valueGetter: (row) => PROVIDER_OPTIONS.find((option) => option.value === row.provider)?.label ?? row.provider,
    },
    { field: 'cost', headerName: t('waDelivery.column.cost'), width: 100, type: 'number', valueGetter: (row) => waMoney(row.cost, currency) },
    {
      field: 'message_id',
      headerName: t('waDelivery.column.messageId'),
      hide: true,
      minWidth: 240,
      type: 'text',
      valueGetter: (row) => row.message_id || EM_DASH,
    },
  ];
}
