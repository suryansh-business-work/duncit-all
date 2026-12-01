import { z } from 'zod';
import type { SimulatorScript, SimulatorScriptInput } from '@duncit/gql-types';

export interface ScriptMessages {
  lineRequired: string;
  seconds: string;
  tooLong: (max: number) => string;
}

export const MAX_LINES = 60;

/** A place in the video, in seconds, as a person writes it. */
const isSeconds = (text: string): boolean => text.trim() !== '' && Number(text) >= 0;

export const scriptSchema = (messages: ScriptMessages) => {
  const text = (max: number) => z.string().trim().max(max, messages.tooLong(max));
  return z.object({
    title: text(120),
    description: text(1000),
    caption: text(2000),
    language: z.enum(['en', 'hi']),
    lines: z.array(z.object({ at_s: z.string().refine(isSeconds, messages.seconds), text: text(600).min(1, messages.lineRequired) })),
  });
};

export type ScriptForm = z.infer<ReturnType<typeof scriptSchema>>;

export const toScriptForm = (script: SimulatorScript): ScriptForm => ({
  title: script.title,
  description: script.description,
  caption: script.caption,
  language: script.language === 'hi' ? 'hi' : 'en',
  lines: script.lines.map((line) => ({ at_s: String(line.at_ms / 1000), text: line.text })),
});

/** The lines in the order they are spoken, each place in milliseconds. */
export const toScriptInput = (form: ScriptForm): SimulatorScriptInput => ({
  ...form,
  lines: form.lines.map(({ at_s, text }) => ({ at_ms: Math.round(Number(at_s) * 1000), text })).sort((a, b) => a.at_ms - b.at_ms),
});
