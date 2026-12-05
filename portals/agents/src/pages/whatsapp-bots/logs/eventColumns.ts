import { formatDateTime } from '@duncit/app-settings';
import type { DuncitColumn, DuncitColumnOption, Translate } from '@duncit/table';
import { labelOf, optionsOf, wordsOf, type CodeKeys } from '../codeWords';
import type { EventRow } from '../queries';

/** What a bot did or decided (the server's BOT_EVENT_TYPES). */
const TYPE_KEYS: CodeKeys = {
  ROUTED: 'agents.whatsappBots.logs.type.ROUTED',
  IGNORED: 'agents.whatsappBots.logs.type.IGNORED',
  SENT: 'agents.whatsappBots.logs.type.SENT',
  SEND_FAILED: 'agents.whatsappBots.logs.type.SEND_FAILED',
  TAKEOVER: 'agents.whatsappBots.logs.type.TAKEOVER',
  RELEASED: 'agents.whatsappBots.logs.type.RELEASED',
};

/** Why: the server's BOT_IGNORE_REASONS and the reasons its routing, sends and takeovers record. */
const REASON_KEYS: CodeKeys = {
  STARTED: 'agents.whatsappBots.logs.reason.STARTED',
  REPLY: 'agents.whatsappBots.logs.reason.REPLY',
  START_FAILED: 'agents.whatsappBots.logs.reason.START_FAILED',
  NO_MATCHING_BOT: 'agents.whatsappBots.logs.reason.NO_MATCHING_BOT',
  TEST_MODE: 'agents.whatsappBots.logs.reason.TEST_MODE',
  TAKEN_OVER: 'agents.whatsappBots.logs.reason.TAKEN_OVER',
  OPT_OUT_KEYWORD: 'agents.whatsappBots.logs.reason.OPT_OUT_KEYWORD',
  GROUP_OR_STATUS: 'agents.whatsappBots.logs.reason.GROUP_OR_STATUS',
  NO_TEXT: 'agents.whatsappBots.logs.reason.NO_TEXT',
  UNKNOWN_SENDER: 'agents.whatsappBots.logs.reason.UNKNOWN_SENDER',
  PAUSED: 'agents.whatsappBots.logs.reason.PAUSED',
  PERSON_WROTE: 'agents.whatsappBots.logs.reason.PERSON_WROTE',
};

/** The bot log: what happened, why, on which number, with whom, which bot, the text and the detail. */
export const eventColumns = (t: Translate, numbers: DuncitColumnOption[]): DuncitColumn<EventRow>[] => [
  { field: 'created_at', headerName: t('agents.whatsappBots.logs.col.when'), width: 170, type: 'date', valueGetter: (row) => formatDateTime(row.created_at) },
  { field: 'type', headerName: t('agents.whatsappBots.logs.col.type'), width: 150, type: 'enum', options: optionsOf(TYPE_KEYS, t), valueGetter: (row) => wordsOf(TYPE_KEYS, row.type, t) },
  { field: 'reason', headerName: t('agents.whatsappBots.logs.col.reason'), width: 190, type: 'enum', options: optionsOf(REASON_KEYS, t), sortable: false, valueGetter: (row) => wordsOf(REASON_KEYS, row.reason, t) },
  { field: 'account_key', headerName: t('agents.whatsappBots.logs.col.number'), width: 170, type: 'enum', options: numbers, sortable: false, valueGetter: (row) => labelOf(numbers, row.account_key) },
  { field: 'contact_key', headerName: t('agents.whatsappBots.logs.col.contact'), width: 170, type: 'text', sortable: false },
  { field: 'flow_name', headerName: t('agents.whatsappBots.logs.col.bot'), width: 170, type: 'text', filterable: false },
  { field: 'text', headerName: t('agents.whatsappBots.logs.col.text'), flex: 1, minWidth: 220, type: 'text', sortable: false, filterable: false },
  { field: 'detail', headerName: t('agents.whatsappBots.logs.col.detail'), width: 240, type: 'text', sortable: false, filterable: false },
];
