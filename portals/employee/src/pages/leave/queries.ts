import { gql } from '@apollo/client';
import type {
  HrLeaveBalance,
  HrLeaveRequest,
  HrLeaveType,
  MutationApplyLeaveArgs,
  MutationCancelMyLeaveArgs,
  MutationDecideLeaveRequestArgs,
  MyLeaveOverview,
  MyLeavePreview,
  QueryMyLeavePreviewArgs,
} from '@duncit/gql-types';

/** Employee > My Leave in one read (null until HR adds me). The dashboard's leave card reads it too. */
export const MY_LEAVE_OVERVIEW = gql`
  query MyLeaveOverview {
    myLeaveOverview {
      employee_id
      can_apply
      leave_year
      leave_year_from
      leave_year_to
      weekly_off_days
      backdate_days
      types {
        id
        name
        paid
        allow_half_day
      }
      balances {
        leave_type {
          id
          name
          paid
        }
        year
        granted
        taken
        pending
        available
      }
      upcoming {
        id
        leave_type_name
        start_date
        end_date
        half_day
        days
        status
      }
      is_manager
      team_pending
    }
  }
`;

/** What both request tables show of a row (DUNCIT TABLE CONTRACT v1). */
const LEAVE_REQUEST_ROW = `
  total
  rows {
    id
    employee_name
    employee_code
    leave_type_name
    paid
    start_date
    end_date
    half_day
    days
    reason
    status
    decision_note
    can_cancel
    created_at
  }
`;

export const MY_LEAVE_REQUESTS_TABLE = gql`
  query MyLeaveRequestsTable($query: TableQueryInput) {
    myLeaveRequestsTable(query: $query) {
      ${LEAVE_REQUEST_ROW}
    }
  }
`;

/** Requests from the people who report to me — what I decide as their manager. */
export const MY_TEAM_LEAVE_REQUESTS_TABLE = gql`
  query MyTeamLeaveRequestsTable($query: TableQueryInput) {
    myTeamLeaveRequestsTable(query: $query) {
      ${LEAVE_REQUEST_ROW}
    }
  }
`;

export const MY_LEAVE_PREVIEW = gql`
  query MyLeavePreview($input: LeaveRequestInput!) {
    myLeavePreview(input: $input) {
      days
      available
      available_after
    }
  }
`;

export const APPLY_LEAVE = gql`
  mutation ApplyLeave($input: LeaveRequestInput!) {
    applyLeave(input: $input) {
      id
      status
    }
  }
`;

export const CANCEL_MY_LEAVE = gql`
  mutation CancelMyLeave($id: ID!, $note: String) {
    cancelMyLeave(id: $id, note: $note) {
      id
      status
      can_cancel
    }
  }
`;

export const DECIDE_LEAVE_REQUEST = gql`
  mutation DecideLeaveRequest($id: ID!, $approve: Boolean!, $note: String) {
    decideLeaveRequest(id: $id, approve: $approve, note: $note) {
      id
      status
    }
  }
`;

export type LeaveTypeOption = Pick<HrLeaveType, 'id' | 'name' | 'paid' | 'allow_half_day'>;
export type LeaveBalanceRow = Pick<HrLeaveBalance, 'year' | 'granted' | 'taken' | 'pending' | 'available'> & {
  leave_type: Pick<HrLeaveType, 'id' | 'name' | 'paid'>;
};
export type UpcomingLeave = Pick<HrLeaveRequest, 'id' | 'leave_type_name' | 'start_date' | 'end_date' | 'half_day' | 'days' | 'status'>;
export type LeaveRequestRow = Pick<
  HrLeaveRequest,
  | 'id'
  | 'employee_name'
  | 'employee_code'
  | 'leave_type_name'
  | 'paid'
  | 'start_date'
  | 'end_date'
  | 'half_day'
  | 'days'
  | 'reason'
  | 'status'
  | 'decision_note'
  | 'can_cancel'
  | 'created_at'
>;

export type LeaveOverviewRecord = Pick<
  MyLeaveOverview,
  | 'employee_id'
  | 'can_apply'
  | 'leave_year'
  | 'leave_year_from'
  | 'leave_year_to'
  | 'weekly_off_days'
  | 'backdate_days'
  | 'is_manager'
  | 'team_pending'
> & { types: LeaveTypeOption[]; balances: LeaveBalanceRow[]; upcoming: UpcomingLeave[] };

export type MyLeaveOverviewData = { myLeaveOverview: LeaveOverviewRecord | null };
export type LeavePreviewRecord = Pick<MyLeavePreview, 'days' | 'available' | 'available_after'>;
export type MyLeavePreviewData = { myLeavePreview: LeavePreviewRecord | null };
export type MyLeavePreviewVars = QueryMyLeavePreviewArgs;
export type ApplyLeaveData = { applyLeave: Pick<HrLeaveRequest, 'id' | 'status'> };
export type ApplyLeaveVars = MutationApplyLeaveArgs;
export type CancelMyLeaveData = { cancelMyLeave: Pick<HrLeaveRequest, 'id' | 'status' | 'can_cancel'> };
export type CancelMyLeaveVars = MutationCancelMyLeaveArgs;
export type DecideLeaveData = { decideLeaveRequest: Pick<HrLeaveRequest, 'id' | 'status'> };
export type DecideLeaveVars = MutationDecideLeaveRequestArgs;
