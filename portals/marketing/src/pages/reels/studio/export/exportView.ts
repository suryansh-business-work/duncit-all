import type { ExportState } from './useReelExport';
import type { PostState } from './useReelPost';

/**
 * What the export dialog shows, read off the two machines behind it: the
 * render (with the file's trip to the server that keeps it), and the upload
 * that runs on a rendered reel when it is posted. Pure, so the dialog is one
 * switch and the states are provable without a render.
 */
export type ExportView =
  | { kind: 'hidden' }
  | { kind: 'busy'; percent: number; statusKey: string; labelKey: string; cancellable: boolean }
  /**
   * Rendered and waiting on the operator: save it, or post it. `downloadUrl` is
   * the file kept on the server; `storeError` says why it was not kept there.
   */
  | { kind: 'ready'; file: File; downloadUrl: string | null; storeError: string | null }
  /** `file` is the rendered reel when the upload failed, so it can be tried again or still saved. */
  | { kind: 'failed'; message: string; file: File | null };

type BusyPhase = 'downloading' | 'rendering' | 'storing' | 'uploading';

const STATUS: Record<BusyPhase, string> = {
  downloading: 'ai.reels.export.downloading',
  rendering: 'ai.reels.export.progress',
  storing: 'ai.reels.export.storing',
  uploading: 'ai.reels.export.uploading',
};

const LABEL: Record<BusyPhase, string> = {
  downloading: 'ai.reels.export.progressLabel',
  rendering: 'ai.reels.export.progressLabel',
  storing: 'ai.reels.export.storeProgressLabel',
  uploading: 'ai.reels.export.uploadProgressLabel',
};

/** The render can be cancelled; an upload, once its bytes are on the wire, cannot. */
const busy = (phase: BusyPhase, progress: number): ExportView => ({
  kind: 'busy',
  percent: Math.round(progress * 100),
  statusKey: STATUS[phase],
  labelKey: LABEL[phase],
  cancellable: phase === 'downloading' || phase === 'rendering',
});

type Rendered = Extract<ExportState, { phase: 'rendered' }>;

function viewOfPost(rendered: Rendered, posting: PostState): ExportView {
  const { file } = rendered;
  if (posting.phase === 'uploading') return busy('uploading', posting.progress);
  if (posting.phase === 'failed') return { kind: 'failed', message: posting.message, file };
  return { kind: 'ready', file, downloadUrl: rendered.stored?.download_url ?? null, storeError: rendered.storeError };
}

export function exportView(render: ExportState, posting: PostState): ExportView {
  if (render.phase === 'idle') return { kind: 'hidden' };
  if (render.phase === 'failed') return { kind: 'failed', message: render.message, file: null };
  if (render.phase === 'rendered') return viewOfPost(render, posting);
  return busy(render.phase, render.progress);
}
