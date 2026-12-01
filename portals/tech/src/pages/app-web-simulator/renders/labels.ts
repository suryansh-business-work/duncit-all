import type { StatusColorMap } from '@duncit/ui';
import type { KeyMap } from '../shared/labels';

export const RENDER_STATUS_KEY: KeyMap = {
  QUEUED: 'simulatorStudio.renders.statusQueued',
  PREPARING: 'simulatorStudio.renders.statusPreparing',
  PROCESSING: 'simulatorStudio.renders.statusProcessing',
  RENDERING: 'simulatorStudio.renders.statusRendering',
  VALIDATING: 'simulatorStudio.renders.statusValidating',
  UPLOADING: 'simulatorStudio.renders.statusUploading',
  COMPLETED: 'simulatorStudio.renders.statusCompleted',
  FAILED: 'simulatorStudio.renders.statusFailed',
  CANCELLED: 'simulatorStudio.renders.statusCancelled',
  DEAD: 'simulatorStudio.renders.statusDead',
};

export const RENDER_STATUS_COLOR: StatusColorMap = {
  QUEUED: 'default',
  PREPARING: 'info',
  PROCESSING: 'info',
  RENDERING: 'info',
  VALIDATING: 'info',
  UPLOADING: 'info',
  COMPLETED: 'success',
  FAILED: 'error',
  CANCELLED: 'default',
  DEAD: 'error',
};

/** Waiting or being made. */
export const RENDER_PENDING: ReadonlySet<string> = new Set(['QUEUED', 'PREPARING', 'PROCESSING', 'RENDERING', 'VALIDATING', 'UPLOADING']);

/** Ended without a video; the server takes these back into the queue. */
export const RENDER_RETRYABLE: ReadonlySet<string> = new Set(['FAILED', 'DEAD', 'CANCELLED']);
