import type { ReelExportEngine, ReelExportStatus } from '../../export.queries';

/**
 * The exports list's enums mapped to their Localization keys, written out in
 * full so the translation gate can see each one is used.
 */
export const EXPORT_STATUS_LABEL: Record<ReelExportStatus, string> = {
  QUEUED: 'ai.reels.exports.statusQueued',
  RENDERING: 'ai.reels.exports.statusRendering',
  UPLOADING: 'ai.reels.exports.statusUploading',
  READY: 'ai.reels.exports.statusReady',
  FAILED: 'ai.reels.exports.statusFailed',
  CANCELLED: 'ai.reels.exports.statusCancelled',
};

export const EXPORT_STATUS_COLOR = {
  QUEUED: 'info',
  RENDERING: 'info',
  UPLOADING: 'info',
  READY: 'success',
  FAILED: 'error',
  CANCELLED: 'default',
} as const satisfies Record<ReelExportStatus, string>;

export const EXPORT_ENGINE_LABEL: Record<ReelExportEngine, string> = {
  BROWSER: 'ai.reels.exports.engineBrowser',
  CLOUD: 'ai.reels.exports.engineCloud',
};

/** Still going: the list keeps reading these until they settle. */
export const isActiveExport = (status: ReelExportStatus): boolean => status === 'QUEUED' || status === 'RENDERING' || status === 'UPLOADING';
