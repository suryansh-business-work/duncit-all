/**
 * The notes: the meeting's transcript, through the console's own prompt
 * (Prompt Management › notetaker.notes.<console>), as strict JSON. The OpenAI
 * task notetaker.notes carries the AI Feature switch, the usage limits and the
 * cost log. A reply that is not the expected shape is a failure, never a guess.
 */
import { z } from 'zod';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { appFormat, getAppTimeZone } from '@utils/app-time';
import { NOTETAKER_NOTES_TASK } from './notetaker.constants';
import { notetakerSettingsService } from './notetakerSettings.service';
import type { LeanNotetakerMeeting, NotetakerNotes } from './notetaker.model';
import type { NotesLanguage } from './notetakerSettings.model';
import { asText, stamp, type MeetingLine } from './notetaker.transcript';

const MAX_CHARS = 60_000;
const CUT = '\n[… the middle of a long meeting was left out …]\n';

const list = z.array(z.string().trim().min(1).max(600)).max(60).catch([]);

export const notesReply = z.object({
  summary: z.string().trim().max(4000),
  decisions: list,
  action_items: z
    .array(z.object({ text: z.string().trim().min(1).max(600), owner: z.string().trim().max(120).catch(''), due: z.string().trim().max(120).catch('') }))
    .max(60)
    .catch([]),
  blockers: list,
  requirements: list,
  objections: list,
  commitments: list,
  follow_ups: list,
  completed_work: list,
  outputs: list,
});

/** What the prompt is told about the language of the notes, by the console's setting. */
export const NOTES_LANGUAGE_RULE: Record<NotesLanguage, string> = {
  same: 'Write the notes in the language the people mostly spoke; when they mixed Hindi and English, write clear English.',
  en: 'Write the notes in clear English.',
  hi: 'Write the notes in clear Hindi, in Devanagari script.',
  hinglish: 'Write the notes in Hinglish: Hindi words in Roman letters mixed with English, the way the team speaks.',
};

function clipped(text: string): string {
  if (text.length <= MAX_CHARS) return text;
  const half = Math.floor((MAX_CHARS - CUT.length) / 2);
  return `${text.slice(0, half)}${CUT}${text.slice(-half)}`;
}

function linkedLabel(meeting: Pick<LeanNotetakerMeeting, 'link'>): string {
  if (!meeting.link) return 'none';
  const what = meeting.link.kind === 'CRM_LEAD' ? `CRM ${meeting.link.entity_type.toLowerCase()} lead` : 'Onboarding meeting';
  return `${what}: ${meeting.link.label || meeting.link.entity_id}`;
}

/** Parse the model's reply; null when it is not the promised JSON. */
export function parseNotes(content: string): NotetakerNotes | null {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    return null;
  }
  const parsed = notesReply.safeParse(raw);
  if (!parsed.success) return null;
  return { ...parsed.data, action_items: parsed.data.action_items.map((item) => ({ ...item, done: false })) };
}

export type NotesResult = { ok: true; notes: NotetakerNotes } | { ok: false; message: string };

export async function writeNotes(meeting: LeanNotetakerMeeting, lines: readonly MeetingLine[]): Promise<NotesResult> {
  if (!lines.length) return { ok: false, message: 'Nothing was said that the transcription could hear, so there is nothing to take notes from.' };
  const prompt = await resolvePrompt(`notetaker.notes.${meeting.source.toLowerCase()}`, {
    now: appFormat(new Date(), "EEEE, yyyy-MM-dd'T'HH:mm:ssxxx"),
    time_zone: getAppTimeZone(),
    title: meeting.title,
    linked: linkedLabel(meeting),
    duration: stamp(lines[lines.length - 1].end_ms),
    speakers: lines.some((l) => l.speaker) ? 'Some lines start with who said them; the rest are not known. Never attribute an unnamed line to a person.' : 'Who said which line is NOT known. Never attribute a line to a person.',
    notes_language: NOTES_LANGUAGE_RULE[(await notetakerSettingsService.source(meeting.source)).row.notes_language],
    transcript: clipped(asText(lines)),
  });
  const res = await openaiChat({
    task: NOTETAKER_NOTES_TASK,
    detail: meeting.source,
    model: prompt.model,
    temperature: 0.2,
    json: true,
    user_id: String(meeting.owner_id),
    messages: [{ role: 'system', content: prompt.content }],
  });
  if (!res.ok) return { ok: false, message: res.message || 'The notes could not be written.' };
  const notes = parseNotes(res.content);
  return notes ? { ok: true, notes } : { ok: false, message: 'The AI answer could not be read. Try again.' };
}
