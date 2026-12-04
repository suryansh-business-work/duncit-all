/**
 * The opening hours form's values, rules and mappers — the shared ones the
 * Partner app and the native app use (@duncit/forms/schemas).
 */
export {
  makeOpeningHoursSchema,
  openingHoursValues,
  toOpeningHoursInput,
  type OpeningHoursSource,
  type OpeningHoursValues,
} from '@duncit/forms/schemas';

/** Sunday (0) to Saturday (6), the order the weekly off days are offered in. */
export const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;
