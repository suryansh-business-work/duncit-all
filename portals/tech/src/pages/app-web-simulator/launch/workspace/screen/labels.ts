import type { StatusColorMap } from '@duncit/ui';
import type { KeyMap } from '../../../shared/labels';

export const CONNECTION_KEY: KeyMap = {
  CONNECTING: 'simulator.connection.connecting',
  LIVE: 'simulator.connection.live',
  OFFLINE: 'simulator.connection.offline',
  REFUSED: 'simulator.connection.refused',
  STOPPED: 'simulator.connection.stopped',
};

export const CONNECTION_COLOR: StatusColorMap = { CONNECTING: 'info', LIVE: 'success', OFFLINE: 'warning', REFUSED: 'error', STOPPED: 'warning' };

/** Why what a person did by hand was not taken. */
export const REFUSAL_KEY: KeyMap = {
  AI_CONTROL: 'simulator.refusal.aiControl',
  FORBIDDEN: 'simulator.refusal.forbidden',
  NOT_FOUND: 'simulator.refusal.notFound',
};

/** FIT fills the panel; the others are a share of the page's own size. */
export const ZOOM_KEY: KeyMap = {
  FIT: 'simulator.view.fit',
  HALF: 'simulator.view.half',
  THREE_QUARTERS: 'simulator.view.threeQuarters',
  FULL: 'simulator.view.actual',
  LARGE: 'simulator.view.large',
};

export const ZOOM_SCALE: Readonly<Record<string, number>> = { HALF: 0.5, THREE_QUARTERS: 0.75, FULL: 1, LARGE: 1.5 };
