import { z } from 'zod';

/** The server's own limits (searchEngine.service.ts). */
export const MAX_GROUPS = 200;
export const MAX_WORDS = 20;
export const MAX_WORD_CHARS = 60;

/** One group per line, words separated by commas, as lists. */
export const splitGroups = (text: string): string[][] =>
  text
    .split('\n')
    .map((line) => line.split(',').map((word) => word.trim()).filter(Boolean))
    .filter((group) => group.length > 0);

export const joinGroups = (groups: readonly (readonly string[])[]): string => groups.map((group) => group.join(', ')).join('\n');

const different = (group: readonly string[]): number => new Set(group.map((word) => word.toLowerCase())).size;

export interface SynonymsMessages {
  tooFew: string;
  tooMany: string;
  tooLong: string;
  tooManyGroups: string;
}

export const synonymsSchema = (messages: SynonymsMessages) =>
  z.object({
    text: z
      .string()
      .refine((text) => splitGroups(text).length <= MAX_GROUPS, messages.tooManyGroups)
      .refine((text) => splitGroups(text).every((group) => different(group) >= 2), messages.tooFew)
      .refine((text) => splitGroups(text).every((group) => different(group) <= MAX_WORDS), messages.tooMany)
      .refine((text) => splitGroups(text).flat().every((word) => word.length <= MAX_WORD_CHARS), messages.tooLong),
  });

export type SynonymsValues = z.infer<ReturnType<typeof synonymsSchema>>;
