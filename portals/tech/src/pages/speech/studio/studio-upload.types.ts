import { z } from 'zod';
import type { Translate } from '../shared';

export const LANGUAGES = ['auto', 'hinglish', 'hi', 'en'] as const;
export const MODELS = ['', 'tiny', 'base', 'small', 'medium', 'large-v3', 'turbo'] as const;
export const TASKS = ['TRANSCRIBE', 'TRANSLATE'] as const;
export const ACCEPT = 'audio/*,video/*,.m4a,.ogg,.opus,.flac,.amr';

export function makeStudioSchema(t: Translate, maxMb: number) {
  return z.object({
    file: z
      .instanceof(File, { error: t('speech.studio.fileRequired') })
      .refine((file) => file.size <= maxMb * 1024 * 1024, { error: t('speech.studio.fileTooLarge', { vars: { mb: maxMb } }) }),
    language: z.enum(LANGUAGES),
    model: z.enum(MODELS),
    task: z.enum(TASKS),
    diarize: z.boolean(),
    analyze: z.boolean(),
  });
}

export type StudioValues = z.output<ReturnType<typeof makeStudioSchema>>;
export type StudioDraft = Omit<StudioValues, 'file'> & { file: File | null };

export const EMPTY: StudioDraft = { file: null, language: 'auto', model: '', task: 'TRANSCRIBE', diarize: false, analyze: true };
