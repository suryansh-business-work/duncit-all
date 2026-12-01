import { z } from 'zod';

export const VOICE_NOTE_MAX = 200;

export const voiceNoteSchema = (messages: { noteTooLong: string }) =>
  z.object({ note: z.string().trim().max(VOICE_NOTE_MAX, messages.noteTooLong) });

export type VoiceNoteForm = z.infer<ReturnType<typeof voiceNoteSchema>>;
