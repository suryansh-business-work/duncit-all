import { Chip, type ChipProps } from '@mui/material';
import type { IntelConnector } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';

const STATUS_KEYS: Record<string, string> = {
  IDLE: 'intel.sync.status.IDLE',
  SYNCING: 'intel.sync.status.SYNCING',
  OK: 'intel.sync.status.OK',
  ERROR: 'intel.sync.status.ERROR',
  SETUP_NEEDED: 'intel.sync.status.SETUP_NEEDED',
};
const STATUS_COLOR: Record<string, ChipProps['color']> = { IDLE: 'default', SYNCING: 'info', OK: 'success', ERROR: 'error', SETUP_NEEDED: 'warning' };

interface Props {
  connector: IntelConnector;
  /** A sync of it is waiting or running now. */
  syncing: boolean;
}

/** A connector's state. One with nothing to read yet says so: calling it healthy would hide why it answers nothing. */
export default function ConnectorStatusChip({ connector: c, syncing }: Readonly<Props>) {
  const { t } = useTranslation();
  let status = c.status;
  if (syncing) status = 'SYNCING';
  else if (c.setup_needed && c.status !== 'ERROR') status = 'SETUP_NEEDED';
  return <Chip size="small" color={STATUS_COLOR[status] ?? 'default'} label={t(STATUS_KEYS[status] ?? 'intel.sync.status.IDLE')} />;
}
