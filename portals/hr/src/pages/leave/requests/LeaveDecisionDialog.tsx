import { useTranslation } from '@duncit/app-settings';
import NoteDialog from '../../../components/NoteDialog';
import type { LeaveRequestRow } from '../queries';
import type { LeaveDecisionKind } from './request-columns';
import { useLeaveDecisions } from './useLeaveDecisions';

export interface LeaveDecision {
  kind: LeaveDecisionKind;
  row: LeaveRequestRow;
}

interface Props {
  decision: LeaveDecision | null;
  onClose: () => void;
  onChanged: (row: LeaveRequestRow) => void;
}

// Every key is written out so the translation gate sees each one as a literal.
const COPY: Readonly<Record<LeaveDecisionKind, { title: string; message: string; label: string; submit: string }>> = {
  approve: { title: 'hrOps.leave.approveTitle', message: 'hrOps.leave.approveMessage', label: 'hrOps.leave.approveNote', submit: 'hrOps.leave.action.approve' },
  decline: { title: 'hrOps.leave.declineTitle', message: 'hrOps.leave.declineMessage', label: 'hrOps.leave.declineNote', submit: 'hrOps.leave.action.decline' },
  cancel: { title: 'hrOps.leave.cancelTitle', message: 'hrOps.leave.cancelMessage', label: 'hrOps.leave.cancelNote', submit: 'hrOps.leave.action.cancel' },
};

/**
 * Approve (an optional note), decline or cancel (a reason the employee is
 * told) one leave request. The server refuses deciding your own.
 */
export default function LeaveDecisionDialog({ decision, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const act = useLeaveDecisions(onChanged);
  if (!decision) return null;
  const { kind, row } = decision;
  const copy = COPY[kind];
  const vars = { name: row.employee_name, type: row.leave_type_name };
  return (
    <NoteDialog
      open
      id={`hr-leave-${kind}`}
      title={t(copy.title, { count: row.days, vars })}
      message={t(copy.message, { vars })}
      label={t(copy.label)}
      required={kind !== 'approve'}
      submitLabel={t(copy.submit)}
      onSubmit={(note) => act(kind, row.id, note)}
      onClose={onClose}
    />
  );
}
