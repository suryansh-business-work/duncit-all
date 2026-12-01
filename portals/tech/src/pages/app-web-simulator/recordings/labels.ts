import type { StatusColorMap } from '@duncit/ui';
import type { KeyMap } from '../shared/labels';

export const RECORDING_STATUS_KEY: KeyMap = {
  RECORDING: 'simulatorStudio.recordings.statusRecording',
  PAUSED: 'simulatorStudio.recordings.statusPaused',
  FINALIZING: 'simulatorStudio.recordings.statusFinalizing',
  READY: 'simulatorStudio.recordings.statusReady',
  FAILED: 'simulatorStudio.recordings.statusFailed',
};

export const RECORDING_STATUS_COLOR: StatusColorMap = {
  RECORDING: 'error',
  PAUSED: 'warning',
  FINALIZING: 'info',
  READY: 'success',
  FAILED: 'error',
};

/** A recording that is still being made. */
export const RECORDING_PENDING: ReadonlySet<string> = new Set(['RECORDING', 'PAUSED', 'FINALIZING']);

/** Why a recording is paused. */
export const PAUSE_KEY: KeyMap = {
  PRIVACY_GUARD: 'simulatorStudio.recordings.pausePrivacyGuard',
  REQUESTED: 'simulatorStudio.recordings.pausePerson',
};

export const PRIVACY_KEY: KeyMap = {
  PENDING: 'simulatorStudio.recordings.privacyPending',
  APPROVED: 'simulatorStudio.recordings.privacyApproved',
  REJECTED: 'simulatorStudio.recordings.privacyRejected',
};

export const PRIVACY_COLOR: StatusColorMap = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'error' };
