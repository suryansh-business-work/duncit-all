import { useCallback, useRef, useState } from 'react';
import { notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { downloadBlob, parseApiError } from '@duncit/utils';
import { frameOf } from '../../composition/aspect';
import { MarketingVideoComposition } from '../../composition/MarketingVideoComposition';
import { videoDurationInFrames } from '../../composition/timing';
import { exportDefaults, toRenderOptions, type ReelRenderOptions } from '../../../../forms/reel-export';
import { useRemotionLicenseKey } from '../../license';
import type { ReelExportRecord } from '../../export.queries';
import type { ReelProject } from '../../types';
import { AssetDownloadError, downloadReelAssets } from './localAssets';
import { useExportRecord, type ExportRecords } from './useExportRecord';

export type ExportState =
  | { phase: 'idle' }
  | { phase: 'downloading'; progress: number }
  | { phase: 'rendering'; progress: number }
  /** Rendered; the file is on its way to the server, where it is kept with a download link. */
  | { phase: 'storing'; progress: number }
  /**
   * Rendered and waiting on the operator: save it, or post it to social.
   * `stored` is its record on the server with the download link; `storeError`
   * says why it was not kept there (the file can still be saved).
   */
  | { phase: 'rendered'; file: File; stored: ReelExportRecord | null; storeError: string | null }
  | { phase: 'failed'; message: string };

type Translate = (key: string, options?: { vars?: Record<string, string> }) => string;

/**
 * Keeps a rendered file on the server under its export record. Answers the
 * state the dialog shows next; a file that could not be kept still waits to be
 * saved, with the reason, and its record is closed as FAILED with that reason.
 */
async function storeRendered(
  records: ExportRecords,
  recordId: string | null,
  file: File,
  onProgress: (share: number) => void,
  t: Translate
): Promise<ExportState> {
  if (!recordId) return { phase: 'rendered', file, stored: null, storeError: t('ai.reels.export.notRecorded') };
  try {
    const stored = await records.keep(recordId, file, onProgress);
    return { phase: 'rendered', file, stored, storeError: null };
  } catch (error) {
    logs.portal.marketing.error('reels', 'exportStore', { error });
    const reason = parseApiError(error, t('ai.reels.export.storeFailedGeneric'));
    records.fail(recordId, reason);
    return { phase: 'rendered', file, stored: null, storeError: reason };
  }
}

const IDLE: ExportState = { phase: 'idle' };

/** What the operator reads when an export fails. */
function failureMessage(error: unknown, t: (key: string, options?: { vars?: Record<string, string> }) => string): string {
  if (error instanceof AssetDownloadError) {
    return t('ai.reels.export.downloadFailed', { vars: { name: error.assetName } });
  }
  return error instanceof Error ? error.message : t('ai.reels.export.failed');
}

/** A file name out of the reel's name: lower-case words joined by dashes, then the file type. */
export function fileNameOf(name: string, container: string): string {
  const words = name.toLowerCase().split(/[^\da-z]+/).filter(Boolean);
  return `${words.join('-') || 'reel'}.${container}`;
}

/**
 * Renders the reel in this browser tab — an MP4 unless the export options chose
 * another file — and holds it for the operator to save, or to post to social.
 *
 * No server takes part: Remotion's web renderer draws the SAME composition the
 * player shows, frame by frame, and encodes it with the browser's own video
 * encoder (WebCodecs). That keeps a minutes-long encode off the API server —
 * which is also the production server — at the cost of needing a browser that
 * can encode H.264, which is checked before a single frame is drawn. The
 * footage is downloaded into the tab first (see `localAssets.ts`), so no frame
 * waits on Google Drive.
 *
 * The renderer is imported only when an export starts; it is a large module
 * and most visits to the studio never export.
 */
export function useReelExport(project: ReelProject) {
  const { t } = useTranslation();
  const [state, setState] = useState<ExportState>(IDLE);
  const abortRef = useRef<AbortController | null>(null);
  /** The options of the last export, so Try again renders the same file. */
  const lastOptions = useRef<ReelRenderOptions | undefined>(undefined);
  const licenseKey = useRemotionLicenseKey();
  const records = useExportRecord();

  /**
   * Render with the options the export form chose; without any, the defaults —
   * H.264 in an MP4 at high quality, the one file every network accepts.
   */
  const start = useCallback(async (chosen?: ReelRenderOptions) => {
    const { spec, assets, name } = project;
    const frame = frameOf(spec);
    const durationInFrames = videoDurationInFrames(spec);
    const options = chosen ?? toRenderOptions(exportDefaults(durationInFrames / spec.fps), spec.fps, durationInFrames);
    lastOptions.current = chosen;
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ phase: 'rendering', progress: 0 });
    const fileName = fileNameOf(name, options.container);
    // The record exists from the first frame, so a failed or cancelled export is kept too.
    const recordId = await records.begin({ projectId: project.id, fileName, options, ...frame, fps: spec.fps, durationInFrames });
    try {
      const { canRenderMediaOnWeb, renderMediaOnWeb } = await import('@remotion/web-renderer');
      const support = await canRenderMediaOnWeb({
        container: options.container,
        videoCodec: options.videoCodec,
        audioCodec: options.audioCodec,
        width: frame.width,
        height: frame.height,
        scale: options.scale,
        muted: options.muted,
        videoBitrate: options.videoBitrate,
        audioBitrate: options.audioBitrate,
      });
      if (!support.canRender) {
        const reason = support.issues.find((issue) => issue.severity === 'error')?.message;
        throw new Error(reason ?? t('ai.reels.export.unsupported'));
      }
      setState({ phase: 'downloading', progress: 0 });
      const local = await downloadReelAssets(assets, spec, controller.signal, (progress) =>
        setState({ phase: 'downloading', progress })
      );
      setState({ phase: 'rendering', progress: 0 });
      const inputProps = { spec, assets: local.assets };
      const result = await renderMediaOnWeb({
        composition: {
          id: 'reel',
          component: MarketingVideoComposition,
          width: frame.width,
          height: frame.height,
          fps: spec.fps,
          durationInFrames,
          defaultProps: inputProps,
        },
        inputProps,
        container: options.container,
        videoCodec: options.videoCodec,
        audioCodec: options.audioCodec,
        videoBitrate: options.videoBitrate,
        audioBitrate: options.audioBitrate,
        muted: options.muted,
        scale: options.scale,
        hardwareAcceleration: options.hardwareAcceleration,
        keyframeIntervalInSeconds: options.keyframeIntervalInSeconds,
        frameRange: options.frameRange,
        signal: controller.signal,
        licenseKey,
        onProgress: ({ progress }) => setState({ phase: 'rendering', progress }),
      }).finally(local.release);
      const blob = await result.getBlob();
      const file = new File([blob], fileName, { type: options.mimeType });
      setState({ phase: 'storing', progress: 0 });
      setState(await storeRendered(records, recordId, file, (progress) => setState({ phase: 'storing', progress }), t));
    } catch (error) {
      // Cancelling is the operator's own choice, not something to report back to them.
      if (controller.signal.aborted) {
        if (recordId) records.cancel(recordId);
        setState(IDLE);
        return;
      }
      logs.portal.marketing.error('reels', 'export', { error });
      const message = failureMessage(error, t);
      if (recordId) records.fail(recordId, message);
      setState({ phase: 'failed', message });
    }
  }, [project, t, licenseKey, records]);

  const cancel = useCallback(() => abortRef.current?.abort(), []);
  const dismiss = useCallback(() => setState(IDLE), []);
  /** The last export again, with the same options. */
  const retry = useCallback(() => start(lastOptions.current), [start]);

  /** Saves the rendered file to the operator's computer and closes the export. */
  const save = useCallback(() => {
    if (state.phase !== 'rendered') return;
    downloadBlob(state.file, state.file.name);
    setState(IDLE);
    notifySuccess(t('ai.reels.export.done'));
  }, [state, t]);

  return { state, start, retry, cancel, dismiss, save };
}

export type ReelExport = ReturnType<typeof useReelExport>;
