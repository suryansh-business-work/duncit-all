import { Chip, Stack, Typography } from '@mui/material';
import type { DuncitColumn, Translate } from '@duncit/table';
import { StatusChip, type StatusColorMap } from '@duncit/ui';
import type { NumberRow } from '../queries';

/** A number's status word and colour; a status the server adds later shows as itself. */
const STATUS_KEYS: Readonly<Record<string, string>> = {
  CONNECTED: 'agents.whatsappBots.status.connected',
  CONNECTING: 'agents.whatsappBots.status.connecting',
  DISCONNECTED: 'agents.whatsappBots.status.disconnected',
  ERROR: 'agents.whatsappBots.status.error',
  READY: 'agents.whatsappBots.status.ready',
  NEEDS_KEYS: 'agents.whatsappBots.status.needsKeys',
};
const STATUS_COLORS: StatusColorMap = { CONNECTED: 'success', READY: 'success', CONNECTING: 'warning', NEEDS_KEYS: 'warning', ERROR: 'error' };

export const statusLabel = (status: string, t: Translate): string => (STATUS_KEYS[status] ? t(STATUS_KEYS[status]) : status);

const botNames = (row: NumberRow): string => row.bots.map((bot) => bot.name).join(', ');

function BotsCell({ row, t }: Readonly<{ row: NumberRow; t: Translate }>) {
  if (row.bots.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('agents.whatsappBots.numbers.noBots')}
      </Typography>
    );
  }
  return (
    <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', py: 0.5 }}>
      {row.bots.map((bot) => (
        <Chip key={bot.id} size="small" variant="outlined" label={bot.name} />
      ))}
    </Stack>
  );
}

/** The columns every provider's numbers table has; the provider adds its own before Actions. */
export const numberColumns = (t: Translate): DuncitColumn<NumberRow>[] => [
  { field: 'label', headerName: t('agents.whatsappBots.numbers.col.label'), flex: 1, minWidth: 180, type: 'text' },
  { field: 'phone', headerName: t('agents.whatsappBots.numbers.col.phone'), width: 160, type: 'text', valueGetter: (row) => row.phone || t('agents.whatsappBots.numbers.noPhone') },
  {
    field: 'status',
    headerName: t('agents.whatsappBots.numbers.col.status'),
    width: 150,
    type: 'text',
    valueGetter: (row) => statusLabel(row.status, t),
    cellRenderer: (row) => <StatusChip status={row.status} colorMap={STATUS_COLORS} label={statusLabel(row.status, t)} />,
  },
  { field: 'bots', headerName: t('agents.whatsappBots.numbers.col.bots'), flex: 1, minWidth: 220, type: 'text', sortable: false, valueGetter: botNames, cellRenderer: (row) => <BotsCell row={row} t={t} /> },
];

export const searchOfNumber = (row: NumberRow): string => `${row.label} ${row.phone} ${botNames(row)}`;
export const numberRowId = (row: NumberRow): string => row.key;
