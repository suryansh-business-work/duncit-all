import { z } from 'zod';
import { PUBLIC_URL_PATTERN } from '@duncit/forms';
import { fallbackT, type Translate } from '@duncit/shell';
import { MEDIA_KINDS, MEDIA_LIMITS, STORAGE_CHOICES } from '../copy';
import type { AddMediaAssetInput, MediaAsset, MediaAssetKind, MediaStorageChoice, UpdateMediaAssetInput } from '../queries';

/** What the form holds. `url` is the uploaded file's address, a pasted public link or a Google Drive file link; unused when editing. */
export interface MediaAssetFormValues {
  url: string;
  name: string;
  kind: MediaAssetKind;
  tags: string[];
  /** Where a new file is kept; unused when editing. */
  storage: MediaStorageChoice;
}

/** Adding asks for the picture; editing changes only its name, kind and tags. */
export type MediaAssetFormMode = 'add' | 'edit';

const KIND_VALUES = MEDIA_KINDS as readonly [MediaAssetKind, ...MediaAssetKind[]];
const STORAGE_VALUES = STORAGE_CHOICES as readonly [MediaStorageChoice, ...MediaStorageChoice[]];

const isHttpsLink = (value: string) => PUBLIC_URL_PATTERN.test(value) && value.toLowerCase().startsWith('https://');

/** The server's own rules (addMediaAsset / updateMediaAsset): a https file, a short name, a kind, a few short tags, a store. */
export const mediaAssetSchema = (t: Translate = fallbackT, mode: MediaAssetFormMode = 'add') =>
  z.object({
    url:
      mode === 'add'
        ? z
            .string()
            .trim()
            .min(1, t('marketing.mediaLibrary.imageRequired'))
            // An empty field already says what is missing; the link rule is for what was typed.
            .refine((value) => !value || isHttpsLink(value), t('marketing.mediaLibrary.imageHttps'))
        : z.string(),
    name: z
      .string()
      .trim()
      .min(1, t('marketing.mediaLibrary.nameRequired'))
      .max(MEDIA_LIMITS.name, t('marketing.mediaLibrary.nameTooLong', { vars: { max: String(MEDIA_LIMITS.name) } })),
    kind: z.enum(KIND_VALUES, { error: t('marketing.mediaLibrary.kindRequired') }),
    // Checked on the list itself, so the message lands under the one tags field rather than on a chip.
    tags: z
      .array(z.string())
      .max(MEDIA_LIMITS.tags, t('marketing.mediaLibrary.tooManyTags', { vars: { max: String(MEDIA_LIMITS.tags) } }))
      .refine((tags) => tags.every((tag) => tag.trim().length <= MEDIA_LIMITS.tag), t('marketing.mediaLibrary.tagTooLong', { vars: { max: String(MEDIA_LIMITS.tag) } })),
    storage: z.enum(STORAGE_VALUES, { error: t('marketing.mediaLibrary.storageRequired') }),
  });

export const blankMediaAssetValues = (kind: MediaAssetKind = 'LOGO', storage: MediaStorageChoice = 'AUTO'): MediaAssetFormValues => ({ url: '', name: '', kind, tags: [], storage });

/** An image's current name, kind and tags, for editing. */
export const mediaAssetValuesOf = (asset: Pick<MediaAsset, 'url' | 'name' | 'kind' | 'tags'>): MediaAssetFormValues => ({
  url: asset.url,
  name: asset.name,
  kind: asset.kind,
  tags: [...asset.tags],
  storage: 'AUTO',
});

/** Tags as the server keeps them: trimmed, no blanks, each once. */
export const cleanTags = (tags: readonly string[]): string[] => [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];

/** A readable name from a picture's file name: `summer-logo_v2.png` → `summer logo v2`. Empty when there is none. */
export function nameFromUrl(url: string): string {
  const trimmed = url.trim();
  const marks = [trimmed.indexOf('?'), trimmed.indexOf('#')].filter((at) => at >= 0);
  const path = marks.length ? trimmed.slice(0, Math.min(...marks)) : trimmed;
  const file = path.slice(path.lastIndexOf('/') + 1);
  let decoded = file;
  try {
    decoded = decodeURIComponent(file);
  } catch {
    // A malformed escape stays as it was typed.
  }
  return decoded
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replaceAll(/[-_]+/g, ' ')
    .trim()
    .slice(0, MEDIA_LIMITS.name);
}

/** The new file, filed in `folderId` (null: the top of the library). */
export const toAddMediaInput = (values: MediaAssetFormValues, folderId: string | null = null): AddMediaAssetInput => ({
  name: values.name.trim(),
  kind: values.kind,
  url: values.url.trim(),
  tags: cleanTags(values.tags),
  folder_id: folderId,
  storage: values.storage,
});

export const toUpdateMediaInput = (values: MediaAssetFormValues): UpdateMediaAssetInput => ({
  name: values.name.trim(),
  kind: values.kind,
  tags: cleanTags(values.tags),
});

export interface MediaAssetFormProps {
  mode: MediaAssetFormMode;
  /** The folder a new file is filed in, by name; empty for the top of the library. */
  folderName?: string;
  defaultValues: MediaAssetFormValues;
  busy: boolean;
  onSubmit: (values: MediaAssetFormValues) => void;
  onCancel: () => void;
}
