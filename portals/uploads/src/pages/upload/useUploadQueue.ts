import { useCallback, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { uploadFileWithTicket } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { errorMessage } from '../../lib/format';
import {
  CREATE_UPLOAD_LINK,
  keepVariables,
  PORTALS_SURFACE,
  type CreateUploadLinkData,
  type CreateUploadLinkVars,
  type KeepOptions,
  type StoredFile,
} from './queries';

export type QueueStatus = 'UPLOADING' | 'DONE' | 'FAILED';

/** One file being sent: how far it is, and what became of it. */
export interface QueueItem {
  id: string;
  file: File;
  /** The choices it was dropped with — a retry sends it to the same place. */
  folder: string;
  keep: KeepOptions;
  status: QueueStatus;
  progress: number;
  error: string | null;
  stored: StoredFile | null;
}

/** The link's two halves, as the shared uploader takes them. */
function passOf(uploadUrl: string) {
  const url = new URL(uploadUrl);
  return { uploadUrl: `${url.origin}${url.pathname}`, ticket: url.searchParams.get('ticket') ?? '' };
}

/**
 * The files this page is sending: each gets its own one-time link and goes up
 * on it, with real byte progress. One that fails can be sent again, on a new
 * link, with the choices it was first sent with.
 */
export function useUploadQueue() {
  const client = useApolloClient();
  const { t } = useTranslation();
  const [items, setItems] = useState<QueueItem[]>([]);
  const counter = useRef(0);

  const patch = useCallback((id: string, change: Partial<QueueItem>) => {
    setItems((all) => all.map((item) => (item.id === id ? { ...item, ...change } : item)));
  }, []);

  const send = useCallback(
    async ({ id, file, folder, keep }: QueueItem) => {
      try {
        const { data } = await client.mutate<CreateUploadLinkData, CreateUploadLinkVars>({
          mutation: CREATE_UPLOAD_LINK,
          variables: { folder, file_name: file.name, surface: PORTALS_SURFACE, mime_type: file.type || null, ...keepVariables(keep) },
        });
        if (!data) throw new Error(t('uploads.upload.failed'));
        const stored = await uploadFileWithTicket(file, passOf(data.createUploadLink.upload_url), (progress) => patch(id, { progress }));
        patch(id, { status: 'DONE', progress: 100, stored: stored as unknown as StoredFile });
      } catch (error: unknown) {
        patch(id, { status: 'FAILED', error: errorMessage(error, t('uploads.upload.failed')) });
      }
    },
    [client, patch, t],
  );

  const add = useCallback(
    (files: readonly File[], folder: string, keep: KeepOptions): Promise<void[]> => {
      const added = files.map<QueueItem>((file) => {
        counter.current += 1;
        return { id: `upload-${counter.current}`, file, folder, keep, status: 'UPLOADING', progress: 0, error: null, stored: null };
      });
      setItems((all) => [...added, ...all]);
      return Promise.all(added.map((item) => send(item)));
    },
    [send],
  );

  const retry = useCallback(
    (item: QueueItem): Promise<void> => {
      patch(item.id, { status: 'UPLOADING', progress: 0, error: null });
      return send(item);
    },
    [patch, send],
  );

  const clearFinished = useCallback(() => setItems((all) => all.filter((item) => item.status === 'UPLOADING')), []);

  return { items, add, retry, clearFinished };
}
