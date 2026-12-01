import { ConfirmDialog } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { useCloneNavigationGuard } from '../../../data-clone/useCloneNavigationGuard';

/** Asks before leaving with an edit that is not saved yet, by a link here or by closing the tab. */
export default function LeaveGuard({ active }: Readonly<{ active: boolean }>) {
  const { t } = useTranslation();
  const { pendingPath, leave, stay } = useCloneNavigationGuard(active);
  return (
    <ConfirmDialog
      open={pendingPath !== null}
      title={t('simulatorEditor.leave.title')}
      message={t('simulatorEditor.leave.body')}
      confirmLabel={t('simulatorEditor.leave.leave')}
      cancelLabel={t('simulatorEditor.leave.stay')}
      destructive
      onConfirm={leave}
      onClose={stay}
    />
  );
}
