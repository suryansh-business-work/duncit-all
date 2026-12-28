import { gql, type TypedDocumentNode } from '@apollo/client';
import type { VenueSetupProgressView } from '@duncit/utils';

/** How far each of the owner's venues is set up. Its own query, so a dashboard still loads if this one fails. */
export const MY_VENUES_SETUP: TypedDocumentNode<{
  myVenues: { id: string; setup_progress: VenueSetupProgressView | null }[];
}> = gql`
  query MyVenuesSetup {
    myVenues {
      id
      setup_progress {
        percent
        ready
        sections {
          key
          required
          done
          total
          missing
        }
      }
    }
  }
`;
