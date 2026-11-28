import type { LeaveTypeValues } from '@duncit/forms/schemas';
import type { LeaveTypeRecord } from '../../queries';

export type LeaveTypeFormValues = LeaveTypeValues;

export interface LeaveTypeFormProps {
  /** The type being changed, or null when adding one. */
  leaveType: LeaveTypeRecord | null;
  /** Gets the API's HrLeaveTypeInput (name trimmed, code upper-cased); resolves true once saved. */
  onSubmit: (values: LeaveTypeFormValues) => Promise<boolean>;
  onCancel: () => void;
}
