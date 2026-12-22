import { encodeHeader, gmailFetch } from '@modules/platform/mailAutomation/gmail.api';
import type { Placement } from './warmup.constants';

/**
 * The Gmail calls warm-up needs beyond Mail Automation's: find the pool's mail
 * wherever Gmail filed it (Spam included), read where it landed, file it, and
 * send a new message. Same REST surface and error handling (gmailFetch).
 */

export interface FoundMessage {
  id: string;
  threadId: string;
  labelIds: string[];
  subject: string;
  messageIdHeader: string;
  referencesHeader: string;
  fromEmail: string;
}

interface MetadataResponse {
  id: string;
  threadId: string;
  labelIds?: string[];
  payload?: { headers?: { name: string; value: string }[] };
}

const header = (raw: MetadataResponse, name: string): string =>
  raw.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

/** Ids of the messages a Gmail search matches, Spam and Trash included. */
export async function searchMessageIds(token: string, query: string, max = 50): Promise<string[]> {
  const params = new URLSearchParams({ q: query, includeSpamTrash: 'true', maxResults: String(max) });
  const res = await gmailFetch<{ messages?: { id: string }[] }>(token, `/messages?${params.toString()}`);
  return (res.messages ?? []).map((m) => m.id);
}

/** Labels and threading headers of one message — no body. */
export async function getMessageMeta(token: string, id: string): Promise<FoundMessage> {
  const params = new URLSearchParams({ format: 'metadata' });
  for (const name of ['Subject', 'Message-ID', 'References', 'From']) params.append('metadataHeaders', name);
  const raw = await gmailFetch<MetadataResponse>(token, `/messages/${id}?${params.toString()}`);
  const from = header(raw, 'From');
  return {
    id: raw.id,
    threadId: raw.threadId,
    labelIds: raw.labelIds ?? [],
    subject: header(raw, 'Subject'),
    messageIdHeader: header(raw, 'Message-ID'),
    referencesHeader: header(raw, 'References'),
    fromEmail: (/<([^>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase(),
  };
}

/** Where Gmail put the message, by its system labels. */
export function placementOf(labelIds: readonly string[]): Placement {
  if (labelIds.includes('SPAM')) return 'SPAM';
  if (labelIds.includes('CATEGORY_PROMOTIONS')) return 'PROMOTIONS';
  if (['CATEGORY_SOCIAL', 'CATEGORY_UPDATES', 'CATEGORY_FORUMS'].some((l) => labelIds.includes(l))) return 'OTHER_TAB';
  return 'INBOX';
}

export async function modifyLabels(token: string, id: string, add: string[], remove: string[]): Promise<void> {
  await gmailFetch(token, `/messages/${id}/modify`, {
    method: 'POST',
    body: JSON.stringify({ addLabelIds: add, removeLabelIds: remove }),
  });
}

/** The id of the user label with this name, created when it is missing. */
export async function ensureLabel(token: string, name: string): Promise<string> {
  const res = await gmailFetch<{ labels?: { id: string; name: string }[] }>(token, '/labels');
  const found = res.labels?.find((l) => l.name === name);
  if (found) return found.id;
  const created = await gmailFetch<{ id: string }>(token, '/labels', {
    method: 'POST',
    body: JSON.stringify({ name, labelListVisibility: 'labelShow', messageListVisibility: 'show' }),
  });
  return created.id;
}

export interface NewMessage {
  fromEmail: string;
  toEmail: string;
  subject: string;
  bodyText: string;
}

/** A new plain-text message as RFC 2822. CR/LF stripped from the address so no header can be injected. */
export function buildNewMime(msg: NewMessage): string {
  const toEmail = msg.toEmail.replaceAll(/[\r\n]/g, '');
  const headers = [
    `From: ${msg.fromEmail.replaceAll(/[\r\n]/g, '')}`,
    `To: ${toEmail}`,
    `Subject: ${encodeHeader(msg.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  return `${headers.join('\r\n')}\r\n\r\n${Buffer.from(msg.bodyText, 'utf8').toString('base64')}`;
}

/** Send a new message as the mailbox. Returns Gmail's message id. */
export async function sendNewMessage(token: string, msg: NewMessage): Promise<string> {
  const raw = Buffer.from(buildNewMime(msg), 'utf8').toString('base64url');
  const sent = await gmailFetch<{ id: string }>(token, '/messages/send', { method: 'POST', body: JSON.stringify({ raw }) });
  return sent.id;
}
