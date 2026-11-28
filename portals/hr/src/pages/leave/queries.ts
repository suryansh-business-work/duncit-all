import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  HrHoliday,
  HrLeaveAdjustment,
  HrLeaveBalance,
  HrLeaveRequest,
  HrLeaveSettings,
  HrLeaveType,
  MutationAdjustHrLeaveBalanceArgs,
  MutationCancelHrLeaveRequestArgs,
  MutationDecideLeaveRequestArgs,
  MutationRemoveHrHolidayArgs,
  MutationSaveHrHolidayArgs,
  MutationSaveHrLeaveTypeArgs,
  MutationUpdateHrLeaveSettingsArgs,
  QueryHrHolidaysArgs,
  QueryHrLeaveBalancesArgs,
  QueryHrLeaveTypesArgs,
} from '@duncit/gql-types';

// The generated shapes, narrowed to what the selections below ask for.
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
  | 'routed_to_hr'
  | 'decided_by'
  | 'decision_note'
  | 'cancellation_note'
  | 'created_at'
>;

export type LeaveTypeRecord = Omit<HrLeaveType, '__typename' | 'updated_at'>;

export type LeaveBalanceRow = Pick<HrLeaveBalance, 'granted' | 'carried' | 'adjusted' | 'taken' | 'pending' | 'available'> & {
  leave_type: Pick<HrLeaveType, 'id' | 'name' | 'paid'>;
};

export type LeaveAdjustmentRow = Pick<HrLeaveAdjustment, 'id' | 'leave_type_name' | 'days' | 'note' | 'by' | 'created_at'>;

export type LeaveSettingsRecord = Pick<HrLeaveSettings, 'weekly_off_days' | 'leave_year_start_month' | 'backdate_days' | 'current_leave_year'>;

export type HolidayRecord = Pick<HrHoliday, 'id' | 'date' | 'name'>;

export interface LeaveBalanceSheet {
  employee_id: string;
  year: number;
  balances: LeaveBalanceRow[];
  adjustments: LeaveAdjustmentRow[];
}

/** HR > Leave and the profile's Leave tab: each selection only the fields its screen shows. */
const REQUEST_SELECTION = `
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
  routed_to_hr
  decided_by
  decision_note
  cancellation_note
  created_at
`;

const TYPE_SELECTION = 'id name code paid annual_quota accrual carry_forward_max allow_half_day active';

const SETTINGS_SELECTION = 'weekly_off_days leave_year_start_month backdate_days current_leave_year';

/** Read through useApolloTableFetch, which maps the grid's query state itself. */
export const HR_LEAVE_REQUESTS_TABLE = gql`
  query HrLeaveRequestsTable($query: TableQueryInput) {
    hrLeaveRequestsTable(query: $query) {
      total
      page
      page_size
      rows { ${REQUEST_SELECTION} }
    }
  }
`;

export const HR_LEAVE_TYPES: TypedDocumentNode<{ hrLeaveTypes: LeaveTypeRecord[] }, QueryHrLeaveTypesArgs> = gql`
  query HrLeaveTypes($include_inactive: Boolean) {
    hrLeaveTypes(include_inactive: $include_inactive) { ${TYPE_SELECTION} }
  }
`;

export const HR_LEAVE_BALANCES: TypedDocumentNode<{ hrLeaveBalances: LeaveBalanceSheet }, QueryHrLeaveBalancesArgs> = gql`
  query HrLeaveBalances($employee_id: ID!, $year: Int) {
    hrLeaveBalances(employee_id: $employee_id, year: $year) {
      employee_id
      year
      balances {
        leave_type { id name paid }
        granted
        carried
        adjusted
        taken
        pending
        available
      }
      adjustments { id leave_type_name days note by created_at }
    }
  }
`;

export const HR_LEAVE_SETTINGS: TypedDocumentNode<{ hrLeaveSettings: LeaveSettingsRecord }, Record<string, never>> = gql`
  query HrLeaveSettings {
    hrLeaveSettings { ${SETTINGS_SELECTION} }
  }
`;

export const HR_HOLIDAYS: TypedDocumentNode<{ hrHolidays: HolidayRecord[] }, QueryHrHolidaysArgs> = gql`
  query HrHolidays($year: Int!) {
    hrHolidays(year: $year) { id date name }
  }
`;

export const DECIDE_LEAVE_REQUEST: TypedDocumentNode<{ decideLeaveRequest: LeaveRequestRow }, MutationDecideLeaveRequestArgs> = gql`
  mutation DecideLeaveRequest($id: ID!, $approve: Boolean!, $note: String) {
    decideLeaveRequest(id: $id, approve: $approve, note: $note) { ${REQUEST_SELECTION} }
  }
`;

export const CANCEL_HR_LEAVE_REQUEST: TypedDocumentNode<{ cancelHrLeaveRequest: LeaveRequestRow }, MutationCancelHrLeaveRequestArgs> = gql`
  mutation CancelHrLeaveRequest($id: ID!, $note: String!) {
    cancelHrLeaveRequest(id: $id, note: $note) { ${REQUEST_SELECTION} }
  }
`;

export const SAVE_HR_LEAVE_TYPE: TypedDocumentNode<{ saveHrLeaveType: LeaveTypeRecord }, MutationSaveHrLeaveTypeArgs> = gql`
  mutation SaveHrLeaveType($id: ID, $input: HrLeaveTypeInput!) {
    saveHrLeaveType(id: $id, input: $input) { ${TYPE_SELECTION} }
  }
`;

export const ADJUST_HR_LEAVE_BALANCE: TypedDocumentNode<{ adjustHrLeaveBalance: boolean }, MutationAdjustHrLeaveBalanceArgs> = gql`
  mutation AdjustHrLeaveBalance($input: HrLeaveAdjustmentInput!) {
    adjustHrLeaveBalance(input: $input)
  }
`;

export const UPDATE_HR_LEAVE_SETTINGS: TypedDocumentNode<{ updateHrLeaveSettings: LeaveSettingsRecord }, MutationUpdateHrLeaveSettingsArgs> = gql`
  mutation UpdateHrLeaveSettings($input: HrLeaveSettingsInput!) {
    updateHrLeaveSettings(input: $input) { ${SETTINGS_SELECTION} }
  }
`;

export const SAVE_HR_HOLIDAY: TypedDocumentNode<{ saveHrHoliday: HolidayRecord }, MutationSaveHrHolidayArgs> = gql`
  mutation SaveHrHoliday($id: ID, $input: HrHolidayInput!) {
    saveHrHoliday(id: $id, input: $input) { id date name }
  }
`;

export const REMOVE_HR_HOLIDAY: TypedDocumentNode<{ removeHrHoliday: boolean }, MutationRemoveHrHolidayArgs> = gql`
  mutation RemoveHrHoliday($id: ID!) {
    removeHrHoliday(id: $id)
  }
`;
