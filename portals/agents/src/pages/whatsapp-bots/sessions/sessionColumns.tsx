import { formatDateTime } from '@duncit/app-settings';
import type { DuncitColumn, DuncitColumnOption, Translate } from '@duncit/table';
import { ActionsMenu } from '@duncit/ui';
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined';
import PauseCircleOutlineIcon from '@mui/icons-material/PauseCircleOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutlined';
import { labelOf, optionsOf, wordsOf, type CodeKeys } from '../codeWords';
import type { SessionRow } from '../queries';

const RUN_STATUS_KEYS: CodeKeys = {
  RUNNING: 'ai.automation.runs.statuses.RUNNING',
  WAITING_REPLY: 'ai.automation.runs.statuses.WAITING_REPLY',
  WAITING_DELAY: 'ai.automation.runs.statuses.WAITING_DELAY',
  COMPLETED: 'ai.automation.runs.statuses.COMPLETED',
  FAILED: 'ai.automation.runs.statuses.FAILED',
  CANCELLED: 'ai.automation.runs.statuses.CANCELLED',
};
const MODE_KEYS: CodeKeys = { LIVE: 'ai.automation.runs.modes.LIVE', TEST: 'ai.automation.runs.modes.TEST' };

export interface SessionColumnsInput {
  /** The provider's bots, for the Bot filter. */
  bots: DuncitColumnOption[];
  /** The provider's numbers, for the Number filter. */
  numbers: DuncitColumnOption[];
  onOpen: (row: SessionRow) => void;
  onPause: (row: SessionRow) => void;
  onRelease: (row: SessionRow) => void;
}

const contactOf = (row: SessionRow, t: Translate): string =>
  row.contact_name ? t('agents.whatsappBots.sessions.contact', { vars: { name: row.contact_name, phone: row.contact_phone } }) : row.contact_phone;

/** One session a row: who, which bot on which number, how it stands, the last line, and its actions. */
export const sessionColumns = (t: Translate, input: SessionColumnsInput): DuncitColumn<SessionRow>[] => [
  { field: 'updated_at', headerName: t('agents.whatsappBots.sessions.col.updated'), width: 170, type: 'date', valueGetter: (row) => (row.updated_at ? formatDateTime(row.updated_at) : '') },
  { field: 'contact_phone', headerName: t('agents.whatsappBots.sessions.col.contact'), width: 220, type: 'text', sortable: false, valueGetter: (row) => contactOf(row, t) },
  { field: 'flow_id', headerName: t('agents.whatsappBots.sessions.col.bot'), width: 180, type: 'enum', options: input.bots, sortable: false, valueGetter: (row) => row.flow_name },
  { field: 'account_key', headerName: t('agents.whatsappBots.sessions.col.number'), width: 170, type: 'enum', options: input.numbers, sortable: false, valueGetter: (row) => labelOf(input.numbers, row.account_key) },
  { field: 'status', headerName: t('agents.whatsappBots.sessions.col.status'), width: 170, type: 'enum', options: optionsOf(RUN_STATUS_KEYS, t), valueGetter: (row) => wordsOf(RUN_STATUS_KEYS, row.status, t) },
  { field: 'mode', headerName: t('agents.whatsappBots.sessions.col.mode'), width: 100, type: 'enum', options: optionsOf(MODE_KEYS, t), sortable: false, valueGetter: (row) => wordsOf(MODE_KEYS, row.mode, t) },
  { field: 'message_count', headerName: t('agents.whatsappBots.sessions.col.messages'), width: 110, type: 'number', sortable: false, filterable: false },
  { field: 'last_message', headerName: t('agents.whatsappBots.sessions.col.lastMessage'), flex: 1, minWidth: 240, type: 'text', sortable: false, filterable: false },
  {
    field: 'actions',
    headerName: t('shell.common.actions'),
    width: 90,
    type: 'actions',
    cellRenderer: (row) => (
      <ActionsMenu
        buttonLabel={t('agents.whatsappBots.sessions.actionsFor', { vars: { contact: contactOf(row, t) } })}
        actions={[
          { key: 'open', label: t('agents.whatsappBots.sessions.open'), icon: <ChatOutlinedIcon fontSize="small" />, onClick: () => input.onOpen(row) },
          { key: 'pause', label: t('agents.whatsappBots.sessions.pause'), icon: <PauseCircleOutlineIcon fontSize="small" />, onClick: () => input.onPause(row) },
          { key: 'release', label: t('agents.whatsappBots.sessions.release'), icon: <PlayCircleOutlineIcon fontSize="small" />, onClick: () => input.onRelease(row) },
        ]}
      />
    ),
  },
];
