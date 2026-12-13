import { z } from 'zod';
import { captionCueMessages, makeCaptionCuesSchema, type Translate } from '@duncit/forms/schemas';
import type { CaptionCue } from '@duncit/utils';

/** How long a line added by hand stays on screen to begin with, in milliseconds. */
export const NEW_CUE_MS = 2000;

/** The shared subtitle rules (@duncit/forms/schemas) over the editor's one field. */
export const captionCuesFormSchema = (t: Translate) => z.object({ cues: makeCaptionCuesSchema(captionCueMessages(t)) });

export interface CaptionCuesFormValues {
  cues: CaptionCue[];
}

/** The editor opens on the stored lines, copied so editing never touches the cached track. */
export const toCaptionCuesValues = (cues: readonly CaptionCue[]): CaptionCuesFormValues => ({
  cues: cues.map((cue) => ({ start_ms: cue.start_ms, end_ms: cue.end_ms, text: cue.text })),
});

/** A new line right after the last one (or at the start), long enough to read. */
export const nextCue = (cues: readonly CaptionCue[]): CaptionCue => {
  const start = cues.reduce((latest, cue) => Math.max(latest, Number.isFinite(cue.end_ms) ? cue.end_ms : 0), 0);
  return { start_ms: start, end_ms: start + NEW_CUE_MS, text: '' };
};

/** A number field's text as milliseconds; empty reads as not a number, so the schema asks for one. */
export const toMs = (raw: string): number => (raw.trim() === '' ? Number.NaN : Number(raw));
