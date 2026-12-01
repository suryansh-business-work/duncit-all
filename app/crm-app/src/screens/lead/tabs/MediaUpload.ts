import * as ImagePicker from 'expo-image-picker';
import { logs } from '@duncit/logs';
import { CRM_LEAD_MEDIA_TYPES } from '@duncit/utils';

import { CrmAppUploadCapsDocument } from '@/graphql/comms';
import type { Translate } from '@/i18n/fallback';
import { gqlRequest } from '@/services/graphql.client';
import { uploadFile } from '@/services/upload';
import { errorMessage } from '@/utils/errors';
import { inSequence } from '@/utils/inSequence';

/** One uploaded file, in the shape the lead media mutations take. */
export interface UploadedImage {
  url: string;
  name: string;
  mime_type: string;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
}

type Asset = ImagePicker.ImagePickerAsset;

/** Where a lead's pictures go: the portal's folder, under the lead. */
export interface MediaPlace {
  folder: string;
  leadId: string;
}

/** A lead's pictures obey the portals' Upload Settings, whichever of the two they are uploaded from. */
const SURFACE = 'PORTALS';
const MB = 1024 * 1024;

/** The largest picture allowed, in MB; null when the rules cannot be read (the server still applies them). */
export async function imageCapMb(): Promise<number | null> {
  try {
    const { uploadSettings } = await gqlRequest(CrmAppUploadCapsDocument, { surface: SURFACE });
    return uploadSettings.max_image_mb;
  } catch (error) {
    logs.crmApp.warn('crm-app/MediaUpload', 'caps', { error });
    return null;
  }
}

/** Pictures chosen from the phone's library as they are, never compressed again (none when the person backs out). */
export async function pickImages(multiple: boolean): Promise<Asset[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    allowsMultipleSelection: multiple,
  });
  return result.canceled ? [] : (result.assets ?? []);
}

/** The file's own name, or the last part of its path when the library gives none. */
const fileNameOf = (asset: Asset): string =>
  asset.fileName || asset.uri.split('/').pop() || asset.assetId || 'image';

/**
 * Upload picked pictures the way the portal does: refuse a type the lead's
 * library does not take or a file over the size cap (naming the file), upload
 * the rest one by one through the app's ImageKit route, and report each stored
 * URL with its type, size and dimensions. A file that fails does not stop the others.
 */
export async function uploadImages(
  assets: readonly Asset[],
  { folder, leadId }: MediaPlace,
  t: Translate,
): Promise<{ uploaded: UploadedImage[]; errors: string[] }> {
  const max = assets.length > 0 ? await imageCapMb() : null;
  const uploaded: UploadedImage[] = [];
  const errors: string[] = [];
  await inSequence(assets, async (asset) => {
    const name = fileNameOf(asset);
    const type = asset.mimeType ?? '';
    if (!(CRM_LEAD_MEDIA_TYPES as readonly string[]).includes(type)) {
      errors.push(t('crm.media.wrongType', { vars: { name } }));
      return;
    }
    if (max !== null && (asset.fileSize ?? 0) > max * MB) {
      errors.push(t('crm.media.tooLarge', { vars: { name, max } }));
      return;
    }
    try {
      const url = await uploadFile({ uri: asset.uri, name, type }, folder, {
        entityId: leadId,
        surface: SURFACE,
      });
      uploaded.push({
        url,
        name,
        mime_type: type,
        size_bytes: asset.fileSize ?? null,
        width: asset.width || null,
        height: asset.height || null,
      });
    } catch (err) {
      errors.push(`${name}: ${errorMessage(err, t('crmApp.common.saveFailed'))}`);
    }
  });
  return { uploaded, errors };
}
