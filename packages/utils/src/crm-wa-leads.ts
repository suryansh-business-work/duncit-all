import type { CrmTone } from './crm-quality-labels';

/**
 * CRM › WhatsApp leads, messages, bulk sends, sending limits and gateway logs: the words and tones
 * of every code the server answers, and the rules both clients apply the same way. Keys are literal
 * so the localization gate sees each one. Shared by the CRM portal and the Duncit CRM app.
 */
export interface WaCodeView {
  labelKey: string;
  tone: CrmTone;
}

const view = (labelKey: string, tone: CrmTone = 'default'): WaCodeView => ({ labelKey, tone });
const UNKNOWN = view('crmWa.common.unknown');
const viewer = (views: Readonly<Record<string, WaCodeView>>) => (code: string | null | undefined): WaCodeView =>
  (code && Object.hasOwn(views, code) ? views[code] : undefined) ?? UNKNOWN;

export const waStageView = viewer({
  NEW: view('crmWa.stage.new', 'info'),
  CONTACTED: view('crmWa.stage.contacted'),
  REPLIED: view('crmWa.stage.replied', 'warning'),
  INTERESTED: view('crmWa.stage.interested', 'success'),
  CONVERTED: view('crmWa.stage.converted', 'success'),
  NOT_INTERESTED: view('crmWa.stage.notInterested', 'error'),
});

export const waNumberStatusView = viewer({
  UNKNOWN: view('crmWa.number.unknown'),
  ON_WHATSAPP: view('crmWa.number.on', 'success'),
  NOT_ON_WHATSAPP: view('crmWa.number.off', 'error'),
});

export const waMessageStatusView = viewer({
  RECEIVED: view('crmWa.message.received'),
  SENDING: view('crmWa.message.sending'),
  SENT: view('crmWa.message.sent'),
  DELIVERED: view('crmWa.message.delivered', 'success'),
  READ: view('crmWa.message.read', 'info'),
  FAILED: view('crmWa.message.failed', 'error'),
});

export const waBroadcastStatusView = viewer({
  DRAFT: view('crmWa.broadcast.draft'),
  RUNNING: view('crmWa.broadcast.running', 'success'),
  PAUSED: view('crmWa.broadcast.paused', 'warning'),
  DONE: view('crmWa.broadcast.done', 'info'),
  CANCELLED: view('crmWa.broadcast.cancelled', 'error'),
});

export const waRecipientStatusView = viewer({
  PENDING: view('crmWa.recipient.pending'),
  SENDING: view('crmWa.recipient.sending', 'warning'),
  SENT: view('crmWa.recipient.sent', 'success'),
  FAILED: view('crmWa.recipient.failed', 'error'),
  SKIPPED: view('crmWa.recipient.skipped', 'info'),
});

export const waLogLevelView = viewer({
  INFO: view('crmWa.log.info', 'info'),
  WARNING: view('crmWa.log.warning', 'warning'),
  ERROR: view('crmWa.log.error', 'error'),
});

export const waHealthView = viewer({
  OK: view('crmWa.health.ok', 'success'),
  CAUTION: view('crmWa.health.caution', 'warning'),
  STOP: view('crmWa.health.stop', 'error'),
});

const REASON_KEYS: Readonly<Record<string, string>> = {
  OPTED_OUT: 'crmWa.reason.optedOut',
  DO_NOT_CAMPAIGN: 'crmWa.reason.doNotCampaign',
  NOT_ON_WHATSAPP: 'crmWa.reason.notOnWhatsapp',
  COOLDOWN: 'crmWa.reason.cooldown',
  LEAD_DELETED: 'crmWa.reason.leadDeleted',
  INTERRUPTED: 'crmWa.reason.interrupted',
  NOT_CONNECTED: 'crmWa.reason.notConnected',
  RESTRICTED: 'crmWa.reason.restricted',
  FAILING: 'crmWa.reason.failing',
  DAILY_LIMIT: 'crmWa.reason.dailyLimit',
  HOURLY_LIMIT: 'crmWa.reason.hourlyLimit',
  NEW_CONTACTS_LIMIT: 'crmWa.reason.newContactsLimit',
  OUTSIDE_HOURS: 'crmWa.reason.outsideHours',
  NEAR_DAILY_LIMIT: 'crmWa.reason.nearDailyLimit',
  HIGH_OPT_OUT: 'crmWa.reason.highOptOut',
  OPEN_ERRORS: 'crmWa.reason.openErrors',
  MOSTLY_STRANGERS: 'crmWa.reason.mostlyStrangers',
  HAS_LINK: 'crmWa.reason.hasLink',
  NO_NAME: 'crmWa.reason.noName',
  NO_OPT_OUT: 'crmWa.reason.noOptOut',
  NEW_CONTACTS_OFF: 'crmWa.reason.newContactsOff',
  ACCOUNT_RESTRICTED: 'crmWa.reason.restricted',
  SESSION_NOT_READY: 'crmWa.reason.notConnected',
  SESSION_LOST: 'crmWa.reason.notConnected',
  KEY_REFUSED: 'crmWa.reason.keyRefused',
  GATEWAY_UNREACHABLE: 'crmWa.reason.gatewayUnreachable',
  RATE_LIMITED: 'crmWa.reason.rateLimited',
  NUMBER_UNREACHABLE: 'crmWa.reason.notOnWhatsapp',
};

/** The sentence of a limit, skip or warning code; null for text that is already a sentence. */
export const waReasonKey = (code: string | null | undefined): string | null =>
  (code && Object.hasOwn(REASON_KEYS, code) ? REASON_KEYS[code] : null) ?? null;

const SOURCE_KEYS: Readonly<Record<string, string>> = {
  session: 'crmWa.log.sourceSession',
  send: 'crmWa.log.sourceSend',
  extraction: 'crmWa.log.sourceExtraction',
  messages: 'crmWa.log.sourceMessages',
  broadcast: 'crmWa.log.sourceBroadcast',
  gateway: 'crmWa.log.sourceGateway',
};
export const WA_LOG_SOURCES = Object.keys(SOURCE_KEYS);
export const waLogSourceKey = (source: string): string => SOURCE_KEYS[source] ?? 'crmWa.common.unknown';

export type WaLogAction = 'RECONNECT' | 'RELINK' | 'PAUSE_SENDING' | 'WAIT' | 'CHECK_NUMBER' | 'CHECK_GATEWAY' | 'NONE';

const ACTION_KEYS: Readonly<Record<WaLogAction, string>> = {
  RECONNECT: 'crmWa.log.actionReconnect',
  RELINK: 'crmWa.log.actionRelink',
  PAUSE_SENDING: 'crmWa.log.actionPause',
  WAIT: 'crmWa.log.actionWait',
  CHECK_NUMBER: 'crmWa.log.actionCheckNumber',
  CHECK_GATEWAY: 'crmWa.log.actionCheckGateway',
  NONE: 'crmWa.log.actionNone',
};
export const waLogActionKey = (action: string): string => ACTION_KEYS[action as WaLogAction] ?? ACTION_KEYS.NONE;
/** Actions a button can carry out; the others are advice. */
export const waLogActionRuns = (action: string): boolean => action === 'RECONNECT' || action === 'PAUSE_SENDING';

/** Kinds of people the pickers offer; any other text is kept too. The server's AI uses the same list. */
export const WA_USER_TYPES = [
  'Resident', 'Student', 'Professional', 'Parent', 'Host', 'Community admin', 'Creator', 'Business', 'Venue', 'Vendor',
  'Trainer', 'Artist', 'Athlete', 'Pet owner', 'Volunteer', 'Job seeker',
] as const;

/** Phone digits as shown: +919876543210, or a word when WhatsApp hides the number. */
export const waPhoneLabel = (phone: string | null | undefined, hidden: string): string => (phone ? `+${phone}` : hidden);

/** The best name of a person, or their number. */
export function waPersonName(
  person: { display_name?: string | null; name?: string | null; push_name?: string | null; phone?: string | null },
  hidden: string,
): string {
  return person.display_name || person.name || person.push_name || waPhoneLabel(person.phone, hidden);
}

/** A group with its community when it has one, e.g. "Runners · Community: Duncit Lucknow". */
export function waGroupLabel(
  group: { jid: string; name: string; community_name?: string | null },
  t: (key: string, options?: { vars?: Record<string, string | number> }) => string,
): string {
  const name = group.name || group.jid;
  return group.community_name ? t('crmWa.common.groupInCommunity', { vars: { group: name, community: group.community_name } }) : name;
}

export const waInitials = (name: string): string =>
  name
    .replace('+', '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

export type WaSendKind = 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';

const MB = 1024 * 1024;
/** What WhatsApp takes, per kind. Larger files are refused before they are uploaded. */
export const WA_MEDIA_RULES: Readonly<Record<Exclude<WaSendKind, 'TEXT'>, { accept: readonly string[]; maxBytes: number }>> = {
  IMAGE: { accept: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * MB },
  VIDEO: { accept: ['video/mp4', 'video/3gpp'], maxBytes: 16 * MB },
  AUDIO: { accept: ['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/aac', 'audio/amr'], maxBytes: 16 * MB },
  DOCUMENT: {
    accept: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
      'text/csv',
    ],
    maxBytes: 16 * MB,
  },
};

export const WA_MEDIA_ACCEPT = Object.values(WA_MEDIA_RULES)
  .flatMap((rule) => rule.accept)
  .join(',');

/** Which kind of message a file makes, or null when WhatsApp does not take it. */
export function waKindOfFile(mime: string): Exclude<WaSendKind, 'TEXT'> | null {
  const kinds = Object.keys(WA_MEDIA_RULES) as Exclude<WaSendKind, 'TEXT'>[];
  return kinds.find((kind) => WA_MEDIA_RULES[kind].accept.includes(mime)) ?? null;
}

/** Why a file cannot be sent, as a copy key, or null. */
export function waFileProblem(file: { type: string; size: number }): string | null {
  const kind = waKindOfFile(file.type);
  if (!kind) return 'crmWa.compose.fileType';
  return file.size > WA_MEDIA_RULES[kind].maxBytes ? 'crmWa.compose.fileSize' : null;
}

const OTHER_KIND_KEY = 'crmWa.kind.other';
const KIND_KEYS: Readonly<Record<string, string>> = {
  TEXT: 'crmWa.kind.text',
  IMAGE: 'crmWa.kind.image',
  VIDEO: 'crmWa.kind.video',
  AUDIO: 'crmWa.kind.audio',
  DOCUMENT: 'crmWa.kind.document',
};
export const waKindKey = (kind: string): string => KIND_KEYS[kind] ?? OTHER_KIND_KEY;

/** Placeholders a message may use, each with what it stands for. */
export const WA_PLACEHOLDERS = [
  { token: '{{name|there}}', labelKey: 'crmWa.compose.tokenName' },
  { token: '{{first_name|there}}', labelKey: 'crmWa.compose.tokenFirstName' },
  { token: '{{group}}', labelKey: 'crmWa.compose.tokenGroup' },
  { token: '{{city}}', labelKey: 'crmWa.compose.tokenCity' },
  { token: '{{area}}', labelKey: 'crmWa.compose.tokenArea' },
] as const;

/** How often a running bulk send or AI job is re-read. */
export const WA_OPS_POLL_MS = 5_000;

export interface WaSelection {
  ids?: string[];
  all_matching?: boolean;
  query?: Record<string, unknown> | null;
  row_from?: number;
  row_to?: number;
}

/** Rows of a view in the order it lists them, counted from 1, both ends included. */
export interface WaRowRange {
  from: number;
  to: number;
}

export const waRowCount = ({ from, to }: WaRowRange): number => to - from + 1;

/**
 * The rows an action covers: the ticked ones, or every row the current view matches. With a range,
 * those rows of the view; its query then has to carry the sort the rows are counted in.
 */
export function waSelection(ids: readonly string[], allMatching: boolean, query: Record<string, unknown>, range?: WaRowRange | null): WaSelection {
  if (range) return { query, row_from: range.from, row_to: range.to };
  return allMatching ? { all_matching: true, query } : { ids: [...ids] };
}

/** A whole-number percentage, 0 when there is no total. */
export const waPercent = (part: number, total: number): number => (total > 0 ? Math.round((part / total) * 100) : 0);
