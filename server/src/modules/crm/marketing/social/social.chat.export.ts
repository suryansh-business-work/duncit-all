import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { appDateTime, appFormat } from '@utils/app-time';
import { SocialAccountModel } from './social.model';
import { chatSlice, periodOf, personOf, type ChatRange, type ChatScope } from './social.chat.period';
import type { SocialConversationDoc, SocialMessageDoc } from './social.conversation.model';

/**
 * Chats as a file: a spreadsheet row per message (CSV), the conversations as
 * data (JSON), or a transcript to read (TXT). Every export is logged with who
 * took it and what it covered; it holds people's private messages.
 */
export const CHAT_EXPORT_FORMATS = ['CSV', 'JSON', 'TXT'] as const;
export type ChatExportFormat = (typeof CHAT_EXPORT_FORMATS)[number];

export interface ChatExportInput extends ChatScope, ChatRange {
  format: ChatExportFormat;
}

const MAX_MESSAGES = 20_000;
const MIME: Record<ChatExportFormat, string> = { CSV: 'text/csv', JSON: 'application/json', TXT: 'text/plain' };
/** A cell starting with one of these is run as a formula by a spreadsheet. */
const FORMULA = /^[=+\-@\t\r]/;

interface Row {
  conversation_id: string;
  network: string;
  account: string;
  person: string;
  username: string;
  score: number | null;
  label: string;
  direction: 'IN' | 'OUT';
  sent_at: string;
  sent_by: string;
  text: string;
  attachments: string;
  links: string;
}

function rowOf(message: SocialMessageDoc, conversation: SocialConversationDoc, account: string): Row {
  return {
    conversation_id: message.conversation_id,
    network: conversation.platform,
    account,
    person: personOf(conversation),
    username: conversation.participant.username,
    score: conversation.chat_score ?? null,
    label: conversation.chat_label ?? '',
    direction: message.direction,
    sent_at: appDateTime(message.sent_at),
    sent_by: message.direction === 'IN' ? personOf(conversation) : message.sent_by_name,
    text: message.text,
    attachments: message.attachments.map((file) => file.url).join(' '),
    links: message.links.map((link) => `${link.short_url} (${link.url})`).join(' '),
  };
}

/** A CSV cell, quoted, with a formula made harmless: someone else typed this text. */
function cell(value: string | number | null): string {
  const raw = String(value ?? '');
  const safe = FORMULA.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

const COLUMNS: (keyof Row)[] = ['conversation_id', 'network', 'account', 'person', 'username', 'score', 'label', 'direction', 'sent_at', 'sent_by', 'text', 'attachments', 'links'];

const toCsv = (rows: readonly Row[]): string => [COLUMNS.join(','), ...rows.map((row) => COLUMNS.map((column) => cell(row[column])).join(','))].join('\r\n');

function byConversation(rows: readonly Row[]): Row[][] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(row.conversation_id, [...(groups.get(row.conversation_id) ?? []), row]);
  return [...groups.values()];
}

const toJson = (rows: readonly Row[]): string =>
  JSON.stringify(
    byConversation(rows).map(([first, ...rest]) => ({
      conversation_id: first.conversation_id,
      network: first.network,
      account: first.account,
      person: first.person,
      username: first.username,
      score: first.score,
      label: first.label,
      messages: [first, ...rest].map(({ direction, sent_at, sent_by, text, attachments, links }) => ({ direction, sent_at, sent_by, text, attachments, links })),
    })),
    null,
    2
  );

const lineOf = (row: Row): string => `[${row.sent_at}] ${row.sent_by}: ${[row.text, row.attachments].filter(Boolean).join(' ')}`;

const toText = (rows: readonly Row[]): string =>
  byConversation(rows)
    .map((group) => [`${group[0].network} · ${group[0].account} · ${group[0].person}`, ...group.map((row) => lineOf(row))].join('\n'))
    .join('\n\n');

const WRITE: Record<ChatExportFormat, (rows: readonly Row[]) => string> = { CSV: toCsv, JSON: toJson, TXT: toText };

export async function exportChats(input: ChatExportInput, user: { id: string }) {
  const period = periodOf(input);
  const slice = await chatSlice(input, period, MAX_MESSAGES);
  if (slice.messages.length === 0) throw new GraphQLError('There are no messages to export for these dates.', { extensions: { code: 'NOTHING_TO_EXPORT' } });
  const accounts = await SocialAccountModel.find({}).select('name handle').lean();
  const names = new Map(accounts.map((account) => [String(account._id), account.name || account.handle]));
  const rows = slice.messages.map((message) => {
    const conversation = slice.conversations.get(message.conversation_id) as SocialConversationDoc;
    return rowOf(message, conversation, names.get(conversation.account_id) ?? '');
  });
  const conversations = new Set(rows.map((row) => row.conversation_id)).size;
  logs.server.info('social-inbox', 'exportChats', {
    by: user.id,
    format: input.format,
    platform: input.platform ?? null,
    account_id: input.account_id ?? null,
    conversation_id: input.conversation_id ?? null,
    from: period.from.toISOString(),
    to: period.to.toISOString(),
    conversations,
    messages: rows.length,
  });
  return {
    filename: `duncit-chats-${(input.platform ?? 'all').toLowerCase()}-${appFormat(new Date(), 'yyyy-MM-dd')}.${input.format.toLowerCase()}`,
    mime_type: MIME[input.format],
    content: WRITE[input.format](rows),
    conversations,
    messages: rows.length,
    truncated: slice.truncated,
  };
}
