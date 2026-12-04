import type { BrandChangeAction, BrandChangeActorType } from './queries';

/**
 * How the enum columns of the brand log read and filter. One list per enum,
 * shared by the filter dropdown and the cell chip, so the label someone filters
 * by is the label they just read. Built from `t`, never frozen at module scope.
 */
// The options are shared with the native Brand Studio.
export {
  brandLogActionOptions as actionOptions,
  brandLogActorOptions as actorOptions,
  brandLogLabelOf as labelOf,
  brandLogSourceOptions as sourceOptions,
  type BrandLogOption,
} from '@duncit/utils';

export const ACTION_COLORS: Record<BrandChangeAction, 'success' | 'info' | 'error'> = {
  CREATE: 'success',
  UPDATE: 'info',
  DELETE: 'error',
};

export const ACTOR_COLORS: Record<BrandChangeActorType, 'primary' | 'warning' | 'default'> = {
  OWNER: 'primary',
  ADMIN: 'warning',
  SYSTEM: 'default',
};
