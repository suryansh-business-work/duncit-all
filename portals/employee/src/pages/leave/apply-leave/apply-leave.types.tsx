import type { LeaveRequestOutput, LeaveRequestValues } from '@duncit/forms/schemas';
import type { LeaveTypeOption } from '../queries';

export type ApplyLeaveFormValues = LeaveRequestValues;

/** The API's LeaveRequestInput, with this dialog's one client_request_id. */
export type ApplyLeaveOutput = LeaveRequestOutput;

export interface ApplyLeaveFormProps {
  /** The leave types HR offers (myLeaveOverview.types). */
  types: LeaveTypeOption[];
  /** How many days back leave may be asked for (the HR setting). */
  backdateDays: number;
  onCancel: () => void;
  /** Resolves true once the request is sent. */
  onSubmit: (input: ApplyLeaveOutput) => Promise<boolean>;
}
