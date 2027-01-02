import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  SaveVenueTableInput,
  VenueStaffTask,
  VenueTable,
  VenueTableAutomations,
  VenueTableDetail,
  VenueTableHistoryEntry,
  VenueTableOpenOrder,
  VenueTableQrCode,
  VenueTableStatus,
  VenueTableStatusSource,
} from '@duncit/gql-types';

/** A table as the floor plan shows it. */
export type FloorTable = Pick<VenueTable, 'id' | 'label' | 'area' | 'floor' | 'seats' | 'status' | 'status_changed_at' | 'status_source'>;

export interface FloorData {
  venueTables: { floors: string[]; tables: FloorTable[] };
}

export type TableHistoryLine = Pick<VenueTableHistoryEntry, 'kind' | 'at' | 'to_status' | 'actor_label'>;

/** One table with what its page shows. */
export type TableDetail = Pick<
  VenueTableDetail,
  'id' | 'venue_id' | 'label' | 'area' | 'floor' | 'seats' | 'sort' | 'status' | 'status_changed_at' | 'status_source' | 'qr_token'
> & {
  automations: Pick<VenueTableAutomations, 'send_paid_to_kitchen' | 'notify_staff' | 'request_cleaning'>;
  open_order?: Pick<VenueTableOpenOrder, 'id' | 'order_no' | 'status' | 'total_paise'> | null;
  history: TableHistoryLine[];
};

export interface TableDetailData {
  venueTable: TableDetail;
}

export type StaffTask = Pick<VenueStaffTask, 'id' | 'table_label' | 'kind' | 'status' | 'accepted_by' | 'created_at'>;

export interface StaffTasksData {
  venueStaffTasks: { tasks: StaffTask[] };
}

export type CompletedTask = Pick<VenueStaffTask, 'id' | 'table_label' | 'kind' | 'done_by' | 'done_at'>;

export interface CompletedTasksData {
  venueStaffTasks: { tasks: CompletedTask[] };
}

export interface TableQrData {
  venueTableQrCode: Pick<VenueTableQrCode, 'url' | 'qr_data_url'>;
}

export interface SetStatusData {
  setVenueTableStatus: { id: string; status: VenueTableStatus; status_source: VenueTableStatusSource };
}

/**
 * Venue Smart's floor plan (venueTable.schema.ts), the same operations and
 * fields the Venue Studio app sends. Owner calls, so no deviceSession.
 */

type IdVars = { id: string };
type VenueVars = { venue_id: string };

export const WEB_FLOOR_TABLES: TypedDocumentNode<FloorData, VenueVars> = gql`
  query VenueSmartTables($venue_id: ID!) {
    venueTables(venue_id: $venue_id) {
      floors
      tables {
        id
        label
        area
        floor
        seats
        status
        status_changed_at
        status_source
      }
    }
  }
`;

export const WEB_FLOOR_TABLE: TypedDocumentNode<TableDetailData, IdVars> = gql`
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
`;

export const WEB_SAVE_TABLE: TypedDocumentNode<{ saveVenueTable: { id: string } }, { input: SaveVenueTableInput }> = gql`
  mutation SaveVenueSmartTable($input: SaveVenueTableInput!) {
    saveVenueTable(input: $input) {
      id
    }
  }
`;

export const WEB_DELETE_TABLE: TypedDocumentNode<{ deleteVenueTable: boolean }, IdVars> = gql`
  mutation DeleteVenueSmartTable($id: ID!) {
    deleteVenueTable(id: $id)
  }
`;

export const WEB_SET_TABLE_STATUS: TypedDocumentNode<SetStatusData, IdVars & { status: VenueTableStatus }> = gql`
  mutation SetVenueSmartTableStatus($id: ID!, $status: VenueTableStatus!) {
    setVenueTableStatus(id: $id, status: $status) {
      id
      status
      status_source
    }
  }
`;

export const WEB_ROTATE_TABLE_QR: TypedDocumentNode<{ rotateVenueTableQr: { id: string; qr_token: string } }, IdVars> = gql`
  mutation RotateVenueSmartTableQr($id: ID!) {
    rotateVenueTableQr(id: $id) {
      id
      qr_token
    }
  }
`;

export const WEB_TABLE_QR: TypedDocumentNode<TableQrData, IdVars> = gql`
  query VenueSmartTableQrCode($id: ID!) {
    venueTableQrCode(id: $id) {
      url
      qr_data_url
    }
  }
`;

export const WEB_STAFF_TASKS: TypedDocumentNode<StaffTasksData, VenueVars> = gql`
  query VenueSmartStaffTasks($venue_id: ID!) {
    venueStaffTasks(venue_id: $venue_id) {
      tasks {
        id
        table_label
        kind
        status
        accepted_by
        created_at
      }
    }
  }
`;

/** The finished tasks, newest first: what was done, by whom and when. */
export const WEB_COMPLETED_TASKS: TypedDocumentNode<CompletedTasksData, VenueVars> = gql`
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
`;

export const WEB_ACCEPT_TASK: TypedDocumentNode<{ acceptVenueStaffTask: { id: string } }, IdVars> = gql`
  mutation AcceptVenueSmartStaffTask($id: ID!) {
    acceptVenueStaffTask(id: $id) {
      id
    }
  }
`;

export const WEB_COMPLETE_TASK: TypedDocumentNode<{ completeVenueStaffTask: { id: string } }, IdVars> = gql`
  mutation CompleteVenueSmartStaffTask($id: ID!) {
    completeVenueStaffTask(id: $id) {
      id
    }
  }
`;
