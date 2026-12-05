import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import { FOLDER_LIMITS, STORAGE_CHOICES } from '../copy';
import type { MediaFolder, MediaFolderInput, MediaFolderSource, MediaStorageChoice } from '../queries';

/** What the folder form holds: its name, what it is, where its files are kept, and a Drive folder's link. */
export interface MediaFolderFormValues {
  name: string;
  source: MediaFolderSource;
  storage: MediaStorageChoice;
  drive_url: string;
}

/** Making a folder asks what it is; changing one keeps that. */
export type MediaFolderFormMode = 'add' | 'edit';

const SOURCES = ['LIBRARY', 'DRIVE'] as const satisfies readonly MediaFolderSource[];
const STORAGE_VALUES = STORAGE_CHOICES as readonly [MediaStorageChoice, ...MediaStorageChoice[]];

/** The server's own rules (createMediaFolder / updateMediaFolder): a short name without a slash, and a Drive link for a new Drive folder. */
export const mediaFolderSchema = (t: Translate = fallbackT, mode: MediaFolderFormMode = 'add') =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, t('marketing.mediaLibrary.folderNameRequired'))
        .max(FOLDER_LIMITS.name, t('marketing.mediaLibrary.folderNameTooLong', { vars: { max: String(FOLDER_LIMITS.name) } }))
        .refine((value) => !value.includes('/'), t('marketing.mediaLibrary.folderNameSlash')),
      source: z.enum(SOURCES, { error: t('marketing.mediaLibrary.folderSourceRequired') }),
      storage: z.enum(STORAGE_VALUES, { error: t('marketing.mediaLibrary.storageRequired') }),
      drive_url: z.string().trim(),
    })
    // A new Drive folder needs its link; a changed one keeps its link when the field is left empty.
    .refine((values) => mode === 'edit' || values.source !== 'DRIVE' || values.drive_url.length > 0, {
      path: ['drive_url'],
      message: t('marketing.mediaLibrary.driveUrlRequired'),
    });

export const blankMediaFolderValues = (): MediaFolderFormValues => ({ name: '', source: 'LIBRARY', storage: 'AUTO', drive_url: '' });

/** A folder as it is, for changing; the Drive link starts empty, meaning "keep it". */
export const mediaFolderValuesOf = (folder: Pick<MediaFolder, 'name' | 'source' | 'storage'>): MediaFolderFormValues => ({
  name: folder.name,
  source: folder.source,
  storage: folder.storage,
  drive_url: '',
});

/** A new folder inside \`parentId\` (null: the top of the library). Only the fields its kind uses are sent. */
export const toCreateFolderInput = (values: MediaFolderFormValues, parentId: string | null): MediaFolderInput =>
  values.source === 'DRIVE'
    ? { name: values.name.trim(), source: 'DRIVE', parent_id: parentId, drive_url: values.drive_url.trim() }
    : { name: values.name.trim(), source: 'LIBRARY', parent_id: parentId, storage: values.storage };

/** A folder's new name, and its new store or Drive link. */
export const toUpdateFolderInput = (values: MediaFolderFormValues): MediaFolderInput =>
  values.source === 'DRIVE' ? { name: values.name.trim(), drive_url: values.drive_url.trim() || null } : { name: values.name.trim(), storage: values.storage };

export interface MediaFolderFormProps {
  mode: MediaFolderFormMode;
  defaultValues: MediaFolderFormValues;
  busy: boolean;
  onSubmit: (values: MediaFolderFormValues) => void;
  onCancel: () => void;
}
