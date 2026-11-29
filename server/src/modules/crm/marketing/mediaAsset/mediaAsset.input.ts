import { z } from 'zod';
import { invalidInput } from './mediaAsset.errors';
import { MEDIA_ASSET_KINDS, MEDIA_LIMITS, type MediaAssetKind } from './mediaAsset.types';

/**
 * What a person may send to add or change a Media Library image, checked the
 * same way for the console form and an MCP client (the form mirrors these
 * bounds in portals/marketing media-asset-form).
 */

/** Tags as stored: trimmed, blanks dropped, the first spelling of a repeated tag kept. */
export function normalizeTags(tags: readonly string[] | null | undefined): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const raw of tags ?? []) {
    const tag = raw.trim().replaceAll(/\s+/g, ' ');
    const key = tag.toLocaleLowerCase();
    if (tag && !seen.has(key)) {
      seen.add(key);
      kept.push(tag);
    }
  }
  return kept;
}

const name = z
  .string()
  .trim()
  .min(1, 'Give the image a name.')
  .max(MEDIA_LIMITS.name, `A name is at most ${MEDIA_LIMITS.name} characters.`);

const tags = z
  .array(z.string())
  .nullish()
  .transform(normalizeTags)
  .refine((list) => list.length <= MEDIA_LIMITS.tags, `At most ${MEDIA_LIMITS.tags} tags.`)
  .refine((list) => list.every((tag) => tag.length <= MEDIA_LIMITS.tag), `A tag is at most ${MEDIA_LIMITS.tag} characters.`);

const kind = z.enum(MEDIA_ASSET_KINDS, { error: 'Pick LOGO, BACKGROUND, PHOTO or STICKER.' });

const addSchema = z.object({
  name,
  kind,
  url: z.string().trim().min(1, 'Give the image.').max(MEDIA_LIMITS.url, 'That link is too long.'),
  tags,
});

const updateSchema = z.object({ name, kind, tags });

export interface AddValues {
  name: string;
  kind: MediaAssetKind;
  url: string;
  tags: string[];
}

export interface UpdateValues {
  name: string;
  kind: MediaAssetKind;
  tags: string[];
}

export function parseAdd(input: unknown): AddValues {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) throw invalidInput(parsed.error);
  return parsed.data;
}

export function parseUpdate(input: unknown): UpdateValues {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) throw invalidInput(parsed.error);
  return parsed.data;
}
