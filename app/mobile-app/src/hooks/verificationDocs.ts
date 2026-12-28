import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

import { UploadImageDocument } from '@/graphql/status';
import { graphqlRequest } from '@/services/graphql.client';

/** A photo or PDF chosen for a verification, before it is uploaded. */
export interface PickedDoc {
  base64: string;
  uri?: string;
  mimeType: string;
  fileName: string;
  size?: number | null;
}

/**
 * Pick a photo from the library, or null when the person cancels. A refused
 * library permission throws `permissionMessage` so the screen can say why.
 */
export async function pickVerificationImage(permissionMessage: string): Promise<PickedDoc | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error(permissionMessage);
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    base64: true,
    quality: 0.8,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset?.base64) return null;
  return {
    base64: asset.base64,
    uri: asset.uri,
    mimeType: asset.mimeType ?? 'image/jpeg',
    fileName: asset.fileName ?? `doc-${Date.now()}.jpg`,
    size: asset.fileSize,
  };
}

/** Pick a PDF, or null when the person cancels. */
export async function pickVerificationPdf(): Promise<PickedDoc | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
  });
  const doc = result.canceled ? undefined : result.assets[0];
  if (!doc) return null;
  const base64 = await FileSystem.readAsStringAsync(doc.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return {
    base64,
    uri: doc.uri,
    mimeType: doc.mimeType ?? 'application/pdf',
    fileName: doc.name ?? `doc-${Date.now()}.pdf`,
    size: doc.size,
  };
}

/** Upload a picked document (to the verifications folder unless told another) and return its URL. */
export async function uploadVerificationDoc(
  doc: PickedDoc,
  folder = '/verifications',
): Promise<string> {
  const uploaded = await graphqlRequest(
    UploadImageDocument,
    {
      fileBase64: `data:${doc.mimeType};base64,${doc.base64}`,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      folder,
      allowDocuments: true,
    },
    { auth: true },
  );
  return uploaded.uploadImageToImagekit.url;
}
