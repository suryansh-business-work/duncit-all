import { getDocumentAsync } from 'expo-document-picker';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { WA_MEDIA_RULES, waKindOfFile, type WaSendKind } from '@duncit/utils';

import { uploadFile } from '@/services/upload';

/** A message's one file, as the form keeps it. No file means a text message. */
export interface WaMediaValue {
  kind: WaSendKind;
  media_url: string;
  file_name: string;
  mime_type: string;
}

export const NO_MEDIA: WaMediaValue = { kind: 'TEXT', media_url: '', file_name: '', mime_type: '' };

/** The upload folder the portal files these in too. */
const FOLDER = 'crm/whatsapp';

export interface PickedWaFile {
  uri: string;
  name: string;
  type: string;
  size: number;
}

const nameOf = (uri: string, name: string | null | undefined): string =>
  name || uri.slice(uri.lastIndexOf('/') + 1);

/** A photo or video from the phone's library; null when the person backs out. */
export async function pickPhotoOrVideo(): Promise<PickedWaFile | null> {
  const result = await launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8 });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    name: nameOf(asset.uri, asset.fileName),
    type: asset.mimeType ?? '',
    size: asset.fileSize ?? 0,
  };
}

/** Any file WhatsApp takes: audio and documents as well as photos and videos. */
export async function pickAnyFile(): Promise<PickedWaFile | null> {
  const result = await getDocumentAsync({
    type: Object.values(WA_MEDIA_RULES).flatMap((rule) => [...rule.accept]),
    copyToCacheDirectory: true,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    name: nameOf(asset.uri, asset.name),
    type: asset.mimeType ?? '',
    size: asset.size ?? 0,
  };
}

/** Upload a file to a public link and answer what the message needs to carry it. */
export async function uploadWaFile(
  file: PickedWaFile,
  onProgress: (percent: number) => void,
): Promise<WaMediaValue> {
  const media_url = await uploadFile({ uri: file.uri, name: file.name, type: file.type }, FOLDER, {
    onProgress,
  });
  return {
    kind: waKindOfFile(file.type) ?? 'DOCUMENT',
    media_url,
    file_name: file.name,
    mime_type: file.type,
  };
}
