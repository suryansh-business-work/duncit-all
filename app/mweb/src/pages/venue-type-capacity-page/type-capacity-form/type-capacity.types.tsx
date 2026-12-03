/**
 * Type & Capacity's values, rules and mappers — the shared ones the Partner
 * app and the native app use (@duncit/forms/schemas), so all three surfaces
 * check a venue's type and spaces the same way before the server does.
 */
export {
  capacityTotal,
  makeVenueTypeCapacitySchema,
  toVenueTypeCapacityInput,
  venueTypeCapacityValues,
  type CapacityItemValues,
  type VenueTypeCapacityValues,
} from '@duncit/forms/schemas';
