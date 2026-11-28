import { useTranslation } from '@duncit/app-settings';
import FormDialog from '../../components/FormDialog';
import { closeOnDone } from '../../lib/close-on-done';
import { ApplyLeaveForm, type ApplyLeaveOutput } from './apply-leave';
import type { LeaveTypeOption } from './queries';

interface Props {
  open: boolean;
  types: LeaveTypeOption[];
  backdateDays: number;
  onClose: () => void;
  onSubmit: (input: ApplyLeaveOutput) => Promise<boolean>;
}

/** The Apply for leave dialog. */
export default function ApplyLeaveDialog({ open, types, backdateDays, onClose, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <FormDialog open={open} title={t('employeeSelf.leave.form.title')} onClose={onClose}>
      <ApplyLeaveForm types={types} backdateDays={backdateDays} onCancel={onClose} onSubmit={closeOnDone(onSubmit, onClose)} />
    </FormDialog>
  );
}
