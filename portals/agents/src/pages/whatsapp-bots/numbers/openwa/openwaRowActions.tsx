import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import type { DuncitColumn, Translate } from '@duncit/table';
import type { ActionsMenuItem } from '@duncit/ui';
import type { NumberRow } from '../../queries';

export interface OpenwaRowHandlers {
  busy: boolean;
  onBots: (row: NumberRow) => void;
  onContinue: (row: NumberRow) => void;
  onCancelLinking: (row: NumberRow) => void;
  onReconnect: (row: NumberRow) => void;
  onDisconnect: (row: NumberRow) => void;
}

/**
 * One OpenWA number's actions. A number with no phone yet is still being linked: continue or give it up.
 * A linked one is disconnected when connected, reconnected when not. Logging out stays in the CRM.
 */
export function openwaRowActions(row: NumberRow, t: Translate, handlers: OpenwaRowHandlers): ActionsMenuItem[] {
  const linked = row.phone !== '';
  const connected = row.status === 'CONNECTED';
  return [
    { key: 'bots', label: t('agents.whatsappBots.numbers.botsOn'), icon: <SmartToyOutlinedIcon fontSize="small" />, onClick: () => handlers.onBots(row) },
    { key: 'continue', label: t('agents.whatsappBots.openwa.continueLinking'), icon: <QrCode2Icon fontSize="small" />, hidden: linked, onClick: () => handlers.onContinue(row) },
    {
      key: 'cancel',
      label: t('agents.whatsappBots.link.cancelLinking'),
      icon: <CancelOutlinedIcon fontSize="small" />,
      hidden: linked,
      disabled: handlers.busy,
      destructive: true,
      onClick: () => handlers.onCancelLinking(row),
    },
    {
      key: 'reconnect',
      label: t('agents.whatsappBots.openwa.reconnect'),
      icon: <RestartAltIcon fontSize="small" />,
      hidden: !linked || connected,
      disabled: handlers.busy || row.status === 'CONNECTING',
      onClick: () => handlers.onReconnect(row),
    },
    {
      key: 'disconnect',
      label: t('agents.whatsappBots.openwa.disconnect'),
      icon: <LinkOffIcon fontSize="small" />,
      hidden: !linked || !connected,
      disabled: handlers.busy,
      onClick: () => handlers.onDisconnect(row),
    },
  ];
}

/** OpenWA's own column: the engine each account is linked on. */
export const openwaColumns = (t: Translate): DuncitColumn<NumberRow>[] => [
  { field: 'engine', headerName: t('agents.whatsappBots.openwa.col.engine'), width: 160, type: 'text', valueGetter: (row) => row.engine || t('agents.whatsappBots.openwa.engineDefault') },
];
