import type { VenueTableStatus } from '@duncit/gql-types';

/** The theme palette each seating status is drawn in, as the app colours it. */
export const STATUS_TONE: Readonly<Record<VenueTableStatus, 'success' | 'error' | 'warning' | 'info'>> = {
  AVAILABLE: 'success',
  IN_USE: 'error',
  CLEANING: 'warning',
  RESERVED: 'info',
};
