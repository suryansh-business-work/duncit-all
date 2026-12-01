import { z } from 'zod';
import type { Translate } from '../shared';
import { LANGUAGES } from '../studio/studio-upload.types';

export function makeLiveSchema(t: Translate) {
  return z.object({
    models: z.array(z.string()).min(1, { error: t('speech.live.modelsRequired') }),
    language: z.enum(LANGUAGES),
  });
}

export type LiveValues = z.output<ReturnType<typeof makeLiveSchema>>;
