import { z } from 'zod';
import { pathRule } from '../../../session-form';

export interface PathMessages {
  pathRequired: string;
  startPath: string;
  startPathLong: string;
}

export const pathSchema = (messages: PathMessages) => z.object({ path: pathRule(messages).refine((value) => value !== '', messages.pathRequired) });

export type PathValues = z.infer<ReturnType<typeof pathSchema>>;
