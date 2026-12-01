import { waAccountLabel } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import type { WaAccount } from '@/features/wa/types';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  account: WaAccount;
  busy: boolean;
  onClose: () => void;
  onLogout: (addNext: boolean) => void;
}

/** Asks before a number is unlinked, and offers to link another one in its place right away. */
export function LogoutDialog({ account, busy, onClose, onLogout }: Readonly<Props>) {
  const { t } = useTranslation();
  const name = waAccountLabel(account, t('crmWaGen.accounts.unnamed'));
  return (
    <ConfirmDialog
      open
      title={t('crmWaGen.accounts.logoutTitle', { vars: { account: name } })}
      message={t('crmWaGen.accounts.logoutBody')}
      confirmLabel={t('crmWaGen.accounts.logout')}
      cancelLabel={t('shell.common.cancel')}
      danger
      busy={busy}
      onConfirm={() => onLogout(false)}
      onCancel={onClose}
      testID="wa-logout"
    >
      <DuncitButton
        label={t('crmWaGen.accounts.logoutAndAdd')}
        onPress={() => onLogout(true)}
        variant="outline"
        tone="danger"
        disabled={busy}
        fullWidth
        testID="wa-logout-add"
      />
    </ConfirmDialog>
  );
}
