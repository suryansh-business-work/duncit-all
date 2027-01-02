import { gql } from '@apollo/client';
import { CLUB_ADMIN_POD_ROW_FIELDS } from '@duncit/pod-form';

/**
 * The shared `CLUB_ADMIN_PODS_TABLE` plus `seats_taken`, so a row's Spots reads
 * the same figure as the native app (guests included, not just the attendee
 * list). mWeb's own document: the shared row fragment also prefills the editor
 * and deliberately selects no tally.
 */
export const MWEB_CLUB_ADMIN_PODS_TABLE = gql`
  query MwebClubAdminPodsTable($club_id: ID, $query: TableQueryInput, $status: PodRowStatus) {
    clubAdminPodsTable(club_id: $club_id, query: $query, status: $status) {
      total
      rows {
        ...ClubAdminPodRowFields
        seats_taken
      }
    }
  }
  ${CLUB_ADMIN_POD_ROW_FIELDS}
`;
