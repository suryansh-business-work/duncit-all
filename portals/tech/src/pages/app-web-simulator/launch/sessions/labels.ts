import type { StatusColorMap } from '@duncit/ui';
import type { KeyMap } from '../../shared/labels';

/** How a session stands, what it is for and who is signed in, in words. */
export const SESSION_STATUS_KEY: KeyMap = {
  STARTING: 'simulator.session.status.starting',
  ACTIVE: 'simulator.session.status.active',
  AUTHENTICATION_REQUIRED: 'simulator.session.status.authenticationRequired',
  CLOSED: 'simulator.session.status.closed',
  FAILED: 'simulator.session.status.failed',
};

export const SESSION_STATUS_COLOR: StatusColorMap = {
  STARTING: 'info',
  ACTIVE: 'success',
  AUTHENTICATION_REQUIRED: 'warning',
  CLOSED: 'default',
  FAILED: 'error',
};

export const SESSION_MODE_KEY: KeyMap = {
  MANUAL: 'simulator.session.mode.manual',
  AI: 'simulator.session.mode.ai',
  HYBRID: 'simulator.session.mode.hybrid',
};

export const AUTH_STATUS_KEY: KeyMap = {
  NONE: 'simulator.session.auth.none',
  AUTHENTICATED: 'simulator.session.auth.authenticated',
  AUTHENTICATION_REQUIRED: 'simulator.session.auth.required',
  FAILED: 'simulator.session.auth.failed',
};
