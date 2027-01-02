import type { VenueTableStatus } from '@duncit/gql-types';

/** The theme palette each seating status is drawn in, as the app colours it. */
export const STATUS_TONE: Readonly<Record<VenueTableStatus, 'success' | 'error' | 'warning' | 'info'>> = {
  AVAILABLE: 'success',
  IN_USE: 'error',
  CLEANING: 'warning',
  RESERVED: 'info',
};

/** The dot's and the stripe's colour at phone width, as the app and its design draw them: a table in use is the theme colour. */
export const PHONE_STATUS_TONE: Readonly<Record<VenueTableStatus, 'success' | 'primary' | 'warning' | 'info'>> = {
  AVAILABLE: 'success',
  IN_USE: 'primary',
  CLEANING: 'warning',
  RESERVED: 'info',
};
