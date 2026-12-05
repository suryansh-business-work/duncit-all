import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { invalidInput } from './mediaAsset.errors';
import { MEDIA_ASSET_KINDS, MEDIA_LIMITS, MEDIA_STORAGE_CHOICES, type MediaAssetKind, type MediaStorageChoice } from './mediaAsset.types';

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

const kind = z.enum(MEDIA_ASSET_KINDS, { error: 'Pick LOGO, BACKGROUND, PHOTO, STICKER, VIDEO or AUDIO.' });

/** A folder by id; null (or nothing) is the top level. */
export const folderRef = z
  .string()
  .trim()
  .refine((id) => isValidObjectId(id), 'That folder does not exist.')
  .nullish()
  .transform((id) => id ?? null);

const storage = z.enum(MEDIA_STORAGE_CHOICES, { error: 'Pick AUTO, IMAGEKIT or VPS.' }).nullish().transform((value) => value ?? null);

const addSchema = z.object({
  name,
  kind,
  url: z.string().trim().min(1, 'Give the file.').max(MEDIA_LIMITS.url, 'That link is too long.'),
  tags,
  folder_id: folderRef,
  storage,
});

// folder_id left out keeps the folder; null moves the file to the top level.
const updateSchema = z.object({ name, kind, tags, folder_id: folderRef.optional() });

const moveSchema = z.object({
  ids: z.array(z.string().trim()).min(1, 'Pick at least one file.').max(MEDIA_LIMITS.move, `Move at most ${MEDIA_LIMITS.move} files at a time.`),
  folder_id: folderRef,
});

export interface AddValues {
  name: string;
  kind: MediaAssetKind;
  url: string;
  tags: string[];
  folder_id: string | null;
  /** null: the folder's own choice, else AUTO. */
  storage: MediaStorageChoice | null;
}

export interface UpdateValues {
  name: string;
  kind: MediaAssetKind;
  tags: string[];
  folder_id?: string | null;
}

export interface MoveValues {
  ids: string[];
  folder_id: string | null;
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

export function parseMove(input: unknown): MoveValues {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) throw invalidInput(parsed.error);
  return parsed.data;
}
