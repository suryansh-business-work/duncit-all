import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Characters a file name may not hold on Android, iOS or a drive the file is saved to. */
const UNSAFE_NAME = /[\/:*?"<>|]+/g;

const safeName = (fileName: string): string => fileName.replaceAll(UNSAFE_NAME, '-');

/**
 * Hand a file to the phone's share sheet (save to Files or Drive, mail it, send
 * it on) — the phone's counterpart of a browser download. False when there is
 * nothing to share or the device has no share sheet, so the caller says so
 * instead of the file silently going nowhere.
 */
async function shareContent(
  content: string,
  fileName: string,
  mimeType: string,
  encoding: FileSystem.EncodingType,
): Promise<boolean> {
  if (!content || !(await Sharing.isAvailableAsync())) return false;
  const uri = `${FileSystem.cacheDirectory}${safeName(fileName)}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding });
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: fileName });
  return true;
}

/** Share a file the server sent as base64 (an Excel export). */
export const shareBase64File = (base64: string, fileName: string, mimeType: string) =>
  shareContent(base64, fileName, mimeType, FileSystem.EncodingType.Base64);

/** Share text as a file (a list downloaded as CSV or JSON). */
export const shareTextFile = (text: string, fileName: string, mimeType: string) =>
  shareContent(text, fileName, mimeType, FileSystem.EncodingType.UTF8);

/** Download a hosted file (a chat's media, a lead's document) and hand it to the share sheet. */
export async function shareRemoteFile(url: string, fileName: string): Promise<boolean> {
  if (!url || !(await Sharing.isAvailableAsync())) return false;
  const target = `${FileSystem.cacheDirectory}${safeName(fileName)}`;
  const { uri, status } = await FileSystem.downloadAsync(url, target);
  if (status < 200 || status >= 300) return false;
  await Sharing.shareAsync(uri, { dialogTitle: fileName });
  return true;
}
