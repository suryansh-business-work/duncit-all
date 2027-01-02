import { gql } from '@/generated/graphql';

/**
 * Venue Smart's floor plan (venueTable.schema.ts): the tables, one table with
 * its history, the table writes and the staff's open tasks. Owner calls, so no
 * deviceSession. Each asks only for what its screen shows.
 */
export const VenueSmartTablesDocument = gql(`
  query VenueSmartTables($venue_id: ID!) {
    venueTables(venue_id: $venue_id) {
      floors
      tables {
        ...VenueSmartTableCard
      }
    }
  }

  fragment VenueSmartTableCard on VenueTable {
    id
    label
    area
    floor
    seats
    status
    status_changed_at
    status_source
  }
`);

export const VenueSmartTableDocument = gql(`
  query VenueSmartTable($id: ID!) {
    venueTable(id: $id) {
      id
      venue_id
      label
      area
      floor
      seats
      sort
      status
      status_changed_at
      status_source
      qr_token
      automations {
        send_paid_to_kitchen
        notify_staff
        request_cleaning
      }
      open_order {
        id
        order_no
        status
        total_paise
      }
      history {
        kind
        at
        to_status
        actor_label
      }
    }
  }
`);

export const SaveVenueSmartTableDocument = gql(`
  mutation SaveVenueSmartTable($input: SaveVenueTableInput!) {
    saveVenueTable(input: $input) {
      id
    }
  }
`);

export const DeleteVenueSmartTableDocument = gql(`
  mutation DeleteVenueSmartTable($id: ID!) {
    deleteVenueTable(id: $id)
  }
`);

export const SetVenueSmartTableStatusDocument = gql(`
  mutation SetVenueSmartTableStatus($id: ID!, $status: VenueTableStatus!) {
    setVenueTableStatus(id: $id, status: $status) {
      id
      status
      status_source
    }
  }
`);

export const RotateVenueSmartTableQrDocument = gql(`
  mutation RotateVenueSmartTableQr($id: ID!) {
    rotateVenueTableQr(id: $id) {
      id
      qr_token
    }
  }
`);

/** The table's QR as a picture: the menu address its sticker carries. */
export const VenueSmartTableQrCodeDocument = gql(`
  query VenueSmartTableQrCode($id: ID!) {
    venueTableQrCode(id: $id) {
      url
      qr_data_url
    }
  }
`);

export const VenueSmartStaffTasksDocument = gql(`
  query VenueSmartStaffTasks($venue_id: ID!) {
    venueStaffTasks(venue_id: $venue_id) {
      tasks {
        ...VenueSmartStaffTask
      }
    }
  }

  fragment VenueSmartStaffTask on VenueStaffTask {
    id
    table_label
    kind
    status
    accepted_by
    created_at
  }
`);

/** The finished tasks, newest first: what was done, by whom and when. */
export const VenueSmartCompletedTasksDocument = gql(`
  query VenueSmartCompletedTasks($venue_id: ID!) {
    venueStaffTasks(venue_id: $venue_id, status: DONE) {
      tasks {
        id
        table_label
        kind
        done_by
        done_at
      }
    }
  }
`);

export const AcceptVenueSmartStaffTaskDocument = gql(`
  mutation AcceptVenueSmartStaffTask($id: ID!) {
    acceptVenueStaffTask(id: $id) {
      id
    }
  }
`);

export const CompleteVenueSmartStaffTaskDocument = gql(`
  mutation CompleteVenueSmartStaffTask($id: ID!) {
    completeVenueStaffTask(id: $id) {
      id
    }
  }
`);
