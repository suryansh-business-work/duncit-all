/** The form's values, config and modes — the shared ones every app's venue form uses. */
export {
  blankRegisterVenueValues,
  categoryLimitOf,
  foodMenuLimitsOf as foodLimitsOf,
  NO_CATEGORY_LIMIT,
  NO_FOOD_MENU_LIMITS as NO_FOOD_LIMITS,
  taxDocTypesOf,
} from '@duncit/forms/schemas';
export { blankFoodOrdering } from '@duncit/utils';
export type { FoodDishValues as FoodMenuRow, FoodOrderingFormValues as FoodOrderingValues } from '@duncit/utils';
export type {
  CapacityRow,
  DocRow,
  FoodMenuLimits as FoodLimits,
  RegisterVenueMode,
  RegisterVenueValues,
  TaxDocTypes,
  TaxToggle,
  VenueLocationValues,
  VenueRegistrationConfig,
  VenueSectionKey,
} from '@duncit/forms/schemas';
