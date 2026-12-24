/**
 * The minutes of a meeting (MOM) and its pointer-wise parts, built once as a small document and drawn in
 * the three ways it leaves the server: email (HTML), Slack (mrkdwn) and WhatsApp (template variables). Every word of the notes is content, never markup: each drawing escapes for its own channel.
 * Outside channels only ever get the notes, never the transcript.
 */
import { escapeHtml } from '@utils/html';
import { appDateTime } from '@utils/app-time';
import type { DeliveryContent, MomSection } from './notetaker.constants';
import { MOM_SECTIONS } from './notetaker.constants';
import type { LeanNotetakerMeeting, NotetakerNotes } from './notetaker.model';
import { actionLine, SECTIONS } from './notetaker.view';

export interface MomBlock {
  title: string;
  paragraph: string;
  items: string[];
}

export interface MomDoc {
  subject: string;
  /** The lines under the title: when, who, how long, what it is linked to. */
  header: string[];
  blocks: MomBlock[];
  /** Where the meeting is in its console; '' when the console's address is not known. */
  link: string;
}

/** What each part is called in a message. */
export const MOM_TITLES: Record<MomSection, string> = {
  summary: 'Summary',
  action_items: 'Action items',
  ...Object.fromEntries(SECTIONS.map((section) => [section.key, section.title])),
} as Record<MomSection, string>;

const WHATSAPP_MAX = 900;
const POINTERS: Record<Exclude<DeliveryContent, 'MOM' | 'SUMMARY'>, MomSection> = {
  ACTION_ITEMS: 'action_items',
  DECISIONS: 'decisions',
  FOLLOW_UPS: 'follow_ups',
};

function minutesLong(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function headerOf(meeting: LeanNotetakerMeeting): string[] {
  const when = appDateTime(meeting.started_at ?? meeting.scheduled_at ?? meeting.created_at);
  const lines = [[when, meeting.duration_seconds ? minutesLong(meeting.duration_seconds) : ''].filter(Boolean).join(' · ')];
  lines.push(`Owner: ${meeting.owner_name || '-'}${meeting.participants ? ` · ${meeting.participants} in the call` : ''}`);
  if (meeting.link) lines.push(`Linked to: ${meeting.link.label || meeting.link.entity_id}`);
  return lines;
}

/** One part of the notes as a block; null when the meeting has nothing there. */
export function blockOf(section: MomSection, notes: NotetakerNotes): MomBlock | null {
  const title = MOM_TITLES[section];
  if (section === 'summary') return notes.summary ? { title, paragraph: notes.summary, items: [] } : null;
  const items = section === 'action_items' ? notes.action_items.map(actionLine) : notes[section];
  return items.length ? { title, paragraph: '', items } : null;
}

/**
 * What a rule sends: the full minutes (the console's chosen sections, in the usual order) or one pointer.
 * Null when there is nothing to send, so an empty message is never posted.
 */
export function buildMom(meeting: LeanNotetakerMeeting, notes: NotetakerNotes, content: DeliveryContent, sections: readonly MomSection[], link: string): MomDoc | null {
  let wanted: MomSection[];
  if (content === 'MOM') wanted = MOM_SECTIONS.filter((section) => sections.includes(section));
  else wanted = [content === 'SUMMARY' ? 'summary' : POINTERS[content]];
  const blocks = wanted.map((section) => blockOf(section, notes)).filter((block): block is MomBlock => block !== null);
  if (!blocks.length) return null;
  const label = content === 'MOM' ? 'Minutes of meeting' : MOM_TITLES[wanted[0]];
  return { subject: `${label}: ${meeting.title}`, header: [meeting.title, ...headerOf(meeting)], blocks, link };
}

export function momHtml(doc: MomDoc): string {
  const [title, ...rest] = doc.header;
  const parts = [`<h2>${escapeHtml(title)}</h2>`, ...rest.map((line) => `<p style="margin:0;color:#555">${escapeHtml(line)}</p>`)];
  for (const block of doc.blocks) {
    parts.push(`<h3>${escapeHtml(block.title)}</h3>`);
    parts.push(block.paragraph ? `<p>${escapeHtml(block.paragraph)}</p>` : `<ul>${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`);
  }
  if (doc.link) parts.push(`<p><a href="${escapeHtml(doc.link)}">Open the meeting</a></p>`);
  return parts.join('');
}

/** Slack's three reserved characters; anything else is safe in mrkdwn text. */
const slackSafe = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function momSlack(doc: MomDoc): string {
  const [title, ...rest] = doc.header;
  const parts = [`*${slackSafe(title)}*`, ...rest.map((line) => `_${slackSafe(line)}_`)];
  for (const block of doc.blocks) parts.push('', `*${slackSafe(block.title)}*`, ...(block.paragraph ? [slackSafe(block.paragraph)] : block.items.map((item) => `• ${slackSafe(item)}`)));
  if (doc.link) parts.push('', `<${doc.link}|Open the meeting>`);
  return parts.join('\n');
}

/** A template variable cannot hold a line break, a tab or a run of spaces. */
const flat = (text: string): string => text.replaceAll(/\s+/g, ' ').trim();

/** The notes as one line for a WhatsApp template variable, cut (with …) at the limit. */
export function momWhatsappBody(doc: MomDoc): string {
  const body = doc.blocks.map((block) => `${block.title}: ${block.paragraph ? flat(block.paragraph) : block.items.map(flat).join('; ')}`).join(' | ');
  return body.length <= WHATSAPP_MAX ? body : `${body.slice(0, WHATSAPP_MAX - 1).trimEnd()}…`;
}

/**
 * The variables of an approved template, filled in order: {{1}} the meeting, {{2}} the notes, {{3}} the link.
 * A template with fewer variables gets fewer; one with more than three is refused by the gateway and the delivery fails with its reason.
 */
export function momWhatsappParams(doc: MomDoc, count: number): string[] {
  const all = [flat(doc.header[0]), momWhatsappBody(doc), doc.link || flat(doc.header[1])];
  return all.slice(0, Math.max(1, Math.min(count, all.length)));
}
