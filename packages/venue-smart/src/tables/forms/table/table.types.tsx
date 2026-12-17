/**
 * The add / edit table form: the shared Venue Smart rules (@duncit/forms/schemas),
 * the same limits the Venue Studio app and the server's saveVenueTable check.
 */
export {
  makeVenueTableSchema,
  toSaveVenueTableInput,
  VENUE_TABLE_LIMITS,
  venueTableFormDefaults,
  type EditableVenueTable,
  type VenueTableFormValues,
} from '@duncit/forms/schemas';
