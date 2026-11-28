import { useTranslation } from '@duncit/app-settings';
import FormDialog from '../../components/FormDialog';
import { closeOnDone } from '../../lib/close-on-done';
import { BankChangeForm, type BankChangeFormOutput } from './bank-change';

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: BankChangeFormOutput) => Promise<boolean>;
}

/** The Change salary account dialog. */
export default function BankChangeDialog({ open, onClose, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <FormDialog open={open} title={t('employeeSelf.bank.form.title')} onClose={onClose}>
      <BankChangeForm onCancel={onClose} onSubmit={closeOnDone(onSubmit, onClose)} />
    </FormDialog>
  );
}
