import { z } from 'zod';
import { parseDriveFolderId } from '@modules/ai/reel/reel.drive';
import { invalidInput } from './mediaAsset.errors';
import { folderRef } from './mediaAsset.input';
import { FOLDER_LIMITS, MEDIA_FOLDER_SOURCES, MEDIA_LIMITS, MEDIA_STORAGE_CHOICES, type MediaFolderSource, type MediaStorageChoice } from './mediaAsset.types';

/**
 * What a person may send to make or change a Media Library folder, checked
 * the same way for the console form and an MCP client (the form mirrors these
 * rules in portals/marketing media-folder-form).
 */

const name = z
  .string()
  .trim()
  .min(1, 'Give the folder a name.')
  .max(FOLDER_LIMITS.name, `A folder name is at most ${FOLDER_LIMITS.name} characters.`)
  .refine((value) => !value.includes('/'), 'A folder name cannot hold a slash.');

const storage = z.enum(MEDIA_STORAGE_CHOICES, { error: 'Pick AUTO, IMAGEKIT or VPS.' });

const driveUrl = z.string().trim().max(MEDIA_LIMITS.url, 'That link is too long.').nullish().transform((value) => value ?? '');

const createSchema = z
  .object({
    name,
    parent_id: folderRef,
    source: z.enum(MEDIA_FOLDER_SOURCES, { error: 'Pick LIBRARY or DRIVE.' }),
    storage: storage.nullish().transform((value) => value ?? 'AUTO'),
    drive_url: driveUrl,
  })
  .superRefine((value, issue) => {
    if (value.source === 'DRIVE' && !parseDriveFolderId(value.drive_url)) {
      issue.addIssue({ code: 'custom', path: ['drive_url'], message: 'Give a Google Drive folder link (or its id).' });
    }
  });

const updateSchema = z.object({
  name,
  storage: storage.nullish().transform((value) => value ?? null),
  drive_url: driveUrl,
});

export interface FolderCreateValues {
  name: string;
  parent_id: string | null;
  source: MediaFolderSource;
  storage: MediaStorageChoice;
  /** DRIVE only: the folder id read from the link. */
  drive_folder_id: string;
  drive_url: string;
}

export interface FolderUpdateValues {
  name: string;
  /** null keeps the folder's store. */
  storage: MediaStorageChoice | null;
  /** DRIVE only: empty keeps the link. */
  drive_url: string;
}

export function parseFolderCreate(input: unknown): FolderCreateValues {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw invalidInput(parsed.error);
  const { drive_url, ...rest } = parsed.data;
  const isDrive = rest.source === 'DRIVE';
  return { ...rest, drive_url: isDrive ? drive_url : '', drive_folder_id: isDrive ? String(parseDriveFolderId(drive_url)) : '' };
}

export function parseFolderUpdate(input: unknown): FolderUpdateValues {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) throw invalidInput(parsed.error);
  return parsed.data;
}
