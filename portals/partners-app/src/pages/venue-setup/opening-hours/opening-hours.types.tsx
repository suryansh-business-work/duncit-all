/**
 * The opening-hours form's rules and mappings live in @duncit/forms/schemas,
 * so the native app's Type, Capacity & Hours screen checks the very same ones.
 */
export {
  makeOpeningHoursSchema as buildOpeningHoursSchema,
  openingHoursValues,
  toOpeningHoursInput,
  type OpeningHoursSource,
  type OpeningHoursValues,
} from '@duncit/forms/schemas';
