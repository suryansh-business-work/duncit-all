import { gql, type TypedDocumentNode } from '@apollo/client';
import type { SwitchableVenue } from '@duncit/utils';

/** One `myVenues` row as the Calendar reads it: the switcher's fields and the venue's holidays. */
export interface CalendarVenue extends SwitchableVenue {
  id: string;
  settings?: { holidays?: string[] | null } | null;
}

/** The owner's venues, at any status, each with the holidays its calendar marks. */
export const MY_VENUES_CALENDAR: TypedDocumentNode<{ myVenues: CalendarVenue[] }> = gql`
  query MyVenuesCalendar {
    myVenues {
      id
      venue_name
      city
      status
      settings {
        holidays
      }
    }
  }
`;
