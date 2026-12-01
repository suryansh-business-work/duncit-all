import { useTranslation } from '@duncit/app-settings';
import FormDialog from '../settings/forms/FormDialog';
import { AccountFormBody, toAccountForm } from './account';
import { AccountAccessFormBody } from './account-access';
import type { AccountRow, VaultApplication } from './queries';
import { RevokeFormBody } from './revoke';
import { SignInFormBody } from './sign-in';
import type { AccountWrites } from './useAccountWrites';

export type AccountDialog = 'edit' | 'access' | 'rotate' | 'revoke';

interface Props {
  open: AccountDialog;
  account: AccountRow;
  writes: AccountWrites;
  onClose: () => void;
  onChanged: (account: AccountRow) => void;
}

const NO_APPLICATIONS: readonly VaultApplication[] = [];

/** The dialog behind each of an account's buttons. A refusal keeps it open. */
export default function AccountDialogs({ open, account, writes, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy } = writes;
  const finish = (saved: AccountRow | null | undefined) => {
    if (!saved) return;
    onChanged(saved);
    onClose();
  };
  const frame = { busy, onClose };
  const buttons = { busy, onCancel: onClose };

  if (open === 'edit') {
    return (
      <FormDialog {...frame} title={t('simulatorAdmin.vault.editTitle')} maxWidth="md">
        <AccountFormBody
          {...buttons}
          initial={toAccountForm(account)}
          creating={false}
          applications={NO_APPLICATIONS}
          onSubmit={async (values) => finish(await writes.update(account, values))}
        />
      </FormDialog>
    );
  }
  if (open === 'access') {
    return (
      <FormDialog {...frame} title={t('simulatorAdmin.vault.accessTitle')}>
        <AccountAccessFormBody {...buttons} account={account} onSubmit={async (values) => finish(await writes.setAccess(account, values))} />
      </FormDialog>
    );
  }
  if (open === 'rotate') {
    return (
      <FormDialog {...frame} title={t('simulatorAdmin.vault.rotateTitle')}>
        <SignInFormBody {...buttons} authType={account.auth_type} onSubmit={async (values) => finish(await writes.rotate(account, values))} />
      </FormDialog>
    );
  }
  return (
    <FormDialog {...frame} title={t('simulatorAdmin.vault.revokeTitle')}>
      <RevokeFormBody {...buttons} onSubmit={async (values) => finish(await writes.revoke(account, values))} />
    </FormDialog>
  );
}
