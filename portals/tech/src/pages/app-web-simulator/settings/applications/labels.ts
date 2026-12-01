import type { StatusColorMap } from '@duncit/ui';
import type { KeyMap } from '../../shared/labels';

export const APPLICATION_KIND_KEY: KeyMap = {
  APP: 'simulatorAdmin.applications.kind.app',
  PORTAL: 'simulatorAdmin.applications.kind.portal',
  WEBSITE: 'simulatorAdmin.applications.kind.website',
};

export const HEALTH_KEY: KeyMap = {
  UNKNOWN: 'simulatorAdmin.applications.health.unknown',
  UP: 'simulatorAdmin.applications.health.up',
  DOWN: 'simulatorAdmin.applications.health.down',
};

export const HEALTH_COLOR: StatusColorMap = { UNKNOWN: 'default', UP: 'success', DOWN: 'error' };
