import { CrmAppUploadTicketDocument } from '@/graphql/comms';
import { gqlRequest } from '@/services/graphql.client';
import { postWithProgress, type UploadAnswer } from '@/services/upload-progress';
import { ApiError } from '@/utils/errors';

/** Where call recordings are filed: the server's `call-recordings` folder, under the uploader. */
export const RECORDINGS_FOLDER = 'call-recordings';

export interface UploadFile {
  uri: string;
  name: string;
  type: string;
}

export interface UploadTarget {
  /** The record the file is for: the server files it in that record's folder. */
  entityId?: string;
  /** Whose Upload Settings apply; the phone's own unless the file is the portal's to rule on. */
  surface?: 'PORTALS' | 'MOBILE';
  /** Told how far the upload is, in whole percent. */
  onProgress?: (percent: number) => void;
}

async function post(url: string, form: FormData): Promise<UploadAnswer> {
  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) throw new ApiError(`Upload failed (HTTP ${res.status})`, res.status);
  return (await res.json()) as UploadAnswer;
}

/**
 * Upload one file the way every Duncit app does: a one-use ticket from
 * getImagekitAuth, then a multipart POST to the server's /upload route, which
 * stores it with the server's own credentials. Returns the stored file's URL.
 */
export async function uploadFile(
  file: UploadFile,
  folder: string,
  { entityId, surface = 'MOBILE', onProgress }: UploadTarget = {},
): Promise<string> {
  const { getImagekitAuth } = await gqlRequest(CrmAppUploadTicketDocument, {
    folder,
    surface,
    entityId,
  });
  const form = new FormData();
  // React Native's FormData streams a { uri, name, type } part from disk.
  form.append('file', file as unknown as Blob);
  const target = `${getImagekitAuth.uploadUrl}?ticket=${encodeURIComponent(getImagekitAuth.ticket)}&fileName=${encodeURIComponent(file.name)}`;
  const body = onProgress
    ? await postWithProgress(target, form, onProgress)
    : await post(target, form);
  if (!body.url) throw new ApiError('Upload answered without a file URL');
  return body.url;
}
