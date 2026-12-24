/**
 * How a meeting leaves the server: the GraphQL shape, and the notes as one
 * document (export, and the body of the CRM activity a reviewed meeting is
 * saved as). Transcript words are content, never markup: everything is escaped.
 */
import { escapeHtml } from '@utils/html';
import { appDateTime } from '@utils/app-time';
import type { LeanNotetakerMeeting, NotetakerNotes } from './notetaker.model';
import { asText, type MeetingLine } from './notetaker.transcript';

const iso = (value: Date | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

export function toView(meeting: LeanNotetakerMeeting) {
  return {
    ...meeting,
    id: String(meeting._id),
    owner_id: String(meeting.owner_id),
    scheduled_at: iso(meeting.scheduled_at),
    started_at: iso(meeting.started_at),
    admitted_at: iso(meeting.admitted_at),
    ended_at: iso(meeting.ended_at),
    consent_confirmed_at: iso(meeting.consent_confirmed_at),
    reviewed_at: iso(meeting.reviewed_at),
    created_at: iso(meeting.created_at),
    segments_total: meeting.segments.length,
    segments_done: meeting.segments.filter((s) => s.status === 'DONE').length,
    transcript_ready: meeting.segments.some((s) => s.status === 'DONE'),
    events: meeting.events.map((e) => ({ ...e, at: iso(e.at) })),
  };
}

export const SECTIONS: { key: Exclude<keyof NotetakerNotes, 'summary' | 'action_items'>; title: string }[] = [
  { key: 'decisions', title: 'Decisions' },
  { key: 'blockers', title: 'Blockers' },
  { key: 'requirements', title: 'Requirements' },
  { key: 'objections', title: 'Objections' },
  { key: 'commitments', title: 'Commitments' },
  { key: 'follow_ups', title: 'Follow-ups' },
  { key: 'completed_work', title: 'Completed work' },
  { key: 'outputs', title: 'Outputs' },
];

export const actionLine = (item: NotetakerNotes['action_items'][number]): string =>
  [item.text, item.owner && `owner: ${item.owner}`, item.due && `due: ${item.due}`].filter(Boolean).join(' · ');

/** The notes as Markdown (markdown = true) or plain text, sections with nothing in them left out. */
export function notesDocument(notes: NotetakerNotes, markdown: boolean): string {
  const heading = (title: string) => (markdown ? `## ${title}` : title.toUpperCase());
  const bullet = (text: string) => (markdown ? `- ${text}` : `* ${text}`);
  const parts = [heading('Summary'), notes.summary || '-'];
  if (notes.action_items.length) parts.push('', heading('Action items'), ...notes.action_items.map((item) => (markdown ? `- [${item.done ? 'x' : ' '}] ${actionLine(item)}` : bullet(actionLine(item)))));
  for (const section of SECTIONS) {
    if (notes[section.key].length) parts.push('', heading(section.title), ...notes[section.key].map(bullet));
  }
  return parts.join('\n');
}

/** Notes, action items and transcript in one document. */
export function exportMeeting(meeting: LeanNotetakerMeeting, lines: readonly MeetingLine[], format: 'MARKDOWN' | 'TEXT'): string {
  const markdown = format === 'MARKDOWN';
  const when = appDateTime(meeting.started_at ?? meeting.scheduled_at ?? meeting.created_at);
  const head = markdown ? [`# ${meeting.title}`, '', `${when} · ${meeting.owner_name}`] : [meeting.title, `${when} · ${meeting.owner_name}`];
  const notes = meeting.notes ? notesDocument(meeting.notes, markdown) : 'No notes yet.';
  const transcript = lines.length ? asText(lines) : 'No transcript yet.';
  return [...head, '', notes, '', markdown ? '## Transcript' : 'TRANSCRIPT', markdown ? `\`\`\`\n${transcript}\n\`\`\`` : transcript].join('\n');
}

/** The CRM activity body: the notes as HTML, every word escaped. */
export function notesHtml(meeting: Pick<LeanNotetakerMeeting, 'title'>, notes: NotetakerNotes): string {
  const list = (items: readonly string[]) => `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`;
  const parts = [`<p><strong>${escapeHtml(meeting.title)}</strong></p>`, `<p>${escapeHtml(notes.summary || '-')}</p>`];
  if (notes.action_items.length) parts.push('<p><strong>Action items</strong></p>', list(notes.action_items.map(actionLine)));
  for (const section of SECTIONS) {
    if (notes[section.key].length) parts.push(`<p><strong>${section.title}</strong></p>`, list(notes[section.key]));
  }
  return parts.join('');
}
