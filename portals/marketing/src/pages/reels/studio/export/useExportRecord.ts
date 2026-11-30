import { useCallback, useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { uploadFileWithTicket } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import type { ReelRenderOptions } from '../../../../forms/reel-export';
import {
  CANCEL_REEL_EXPORT,
  COMPLETE_REEL_EXPORT,
  FAIL_REEL_EXPORT,
  PREPARE_REEL_EXPORT_UPLOAD,
  START_REEL_EXPORT,
  type ReelExportRecord,
} from '../../export.queries';

/** What the record of a browser export is started with. */
export interface ExportRecordStart {
  projectId: string;
  fileName: string;
  options: ReelRenderOptions;
  /** The reel's own frame, before the export's scale. */
  width: number;
  height: number;
  fps: number;
  /** Frames the whole reel runs; a chosen stretch counts only its own frames. */
  durationInFrames: number;
}

/** Every open list of exports is read again once a record changes. */
const REFRESH = { refetchQueries: ['MarketingReelExports'] };

const lengthInFrames = (start: ExportRecordStart): number => {
  const range = start.options.frameRange;
  return range ? range[1] - range[0] + 1 : start.durationInFrames;
};

/**
 * The record a browser export leaves on the server, kept beside the render:
 * started with the first frame, then — once the file exists — the file goes to
 * the server on a one-time ticket and the server measures it and marks it
 * READY with a download link. A failure or a cancel is kept too.
 *
 * Only the bookkeeping lives here; `useReelExport` decides when each step runs.
 * A record that could not be started never stops the render: the operator can
 * still save the file to their computer.
 */
export function useExportRecord() {
  const { t } = useTranslation();
  const [startMut] = useMutation<{ startReelExport: { id: string } }>(START_REEL_EXPORT, REFRESH);
  const [prepareMut] = useMutation<{ prepareReelExportUpload: { upload_url: string; ticket: string } }>(PREPARE_REEL_EXPORT_UPLOAD);
  const [completeMut] = useMutation<{ completeReelExport: ReelExportRecord }>(COMPLETE_REEL_EXPORT, REFRESH);
  const [failMut] = useMutation(FAIL_REEL_EXPORT, REFRESH);
  const [cancelMut] = useMutation(CANCEL_REEL_EXPORT, REFRESH);

  /** Starts the record; null when the server could not be reached, so the render goes on without one. */
  const begin = useCallback(
    async (start: ExportRecordStart): Promise<string | null> => {
      const { options } = start;
      try {
        const { data } = await startMut({
          variables: {
            input: {
              project_id: start.projectId,
              file_name: start.fileName,
              container: options.container,
              video_codec: options.videoCodec ?? '',
              width: Math.round(start.width * options.scale),
              height: Math.round(start.height * options.scale),
              fps: start.fps,
              duration_ms: Math.round((lengthInFrames(start) / start.fps) * 1000),
              scale: options.scale,
              muted: options.muted,
            },
          },
        });
        return data?.startReelExport.id ?? null;
      } catch (error) {
        logs.portal.marketing.error('reels', 'exportRecordStart', { error });
        return null;
      }
    },
    [startMut]
  );

  /** Sends the rendered file to the server and answers the READY record. Throws with the server's reason. */
  const keep = useCallback(
    async (id: string, file: File, onProgress: (share: number) => void): Promise<ReelExportRecord> => {
      const { data } = await prepareMut({ variables: { id, size_bytes: file.size } });
      const target = data?.prepareReelExportUpload;
      if (!target) throw new Error(t('ai.reels.export.storeFailedGeneric'));
      await uploadFileWithTicket(file, { uploadUrl: target.upload_url, ticket: target.ticket }, (pct) => onProgress(pct / 100));
      const done = await completeMut({ variables: { id } });
      if (!done.data) throw new Error(t('ai.reels.export.storeFailedGeneric'));
      return done.data.completeReelExport;
    },
    [prepareMut, completeMut, t]
  );

  /** Keeps why the export stopped. Reported in the background: the operator already sees the failure. */
  const fail = useCallback(
    (id: string, message: string) => {
      failMut({ variables: { id, error: message.slice(0, 500) } }).catch((error: unknown) =>
        logs.portal.marketing.error('reels', 'exportRecordFail', { error })
      );
    },
    [failMut]
  );

  /** The operator cancelled the render. */
  const cancel = useCallback(
    (id: string) => {
      cancelMut({ variables: { id } }).catch((error: unknown) => logs.portal.marketing.error('reels', 'exportRecordCancel', { error }));
    },
    [cancelMut]
  );

  // One object for the hook's life, so the export callbacks that depend on it stay stable.
  return useMemo(() => ({ begin, keep, fail, cancel }), [begin, keep, fail, cancel]);
}

export type ExportRecords = ReturnType<typeof useExportRecord>;
