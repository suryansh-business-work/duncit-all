import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Grid } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { SOCIAL_ACCOUNTS_PATH } from '../../../../lib/routes';
import { ImportDialog } from '../import-form';
import { READ_SOCIAL_FOLLOWERS, type SocialFollowerAccount } from '../queries';
import AccountCard from './AccountCard';

interface Props {
  accounts: readonly SocialFollowerAccount[];
  /** Whether this person may update a list or add a file. */
  canManage: boolean;
  onChanged: () => void;
}

/** Every connected account: how many follow it, how many are listed, and updating its list. */
export default function AccountCards({ accounts, canManage, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [importFor, setImportFor] = useState<string | null>(null);
  // The answer is every account as it stands now, so the cards change with it.
  const [readMut] = useMutation<{ readSocialFollowers: SocialFollowerAccount[] }>(READ_SOCIAL_FOLLOWERS);

  const read = async (id: string) => {
    try {
      await readMut({ variables: { account_id: id } });
      notify(t('marketing.followers.updateStarted'), 'success');
      onChanged();
    } catch (error_) {
      notify(parseApiError(error_), 'error');
    }
  };

  if (accounts.length === 0) {
    return (
      <Alert
        severity="info"
        action={
          <DuncitButton component={RouterLink} to={SOCIAL_ACCOUNTS_PATH} size="small" color="inherit">
            {t('marketing.followers.openAccounts')}
          </DuncitButton>
        }
        data-testid="followers-no-accounts"
      >
        {t('marketing.followers.accountsEmpty')}
      </Alert>
    );
  }
  return (
    <>
      <Grid container spacing={2} data-tour="follower-accounts">
        {accounts.map((account) => (
          <Grid key={account.id} size={{ xs: 12, sm: 6, lg: 4 }}>
            <AccountCard account={account} canManage={canManage} onRead={read} onImport={setImportFor} />
          </Grid>
        ))}
      </Grid>
      {importFor && <ImportDialog accounts={accounts} accountId={importFor} onClose={() => setImportFor(null)} onAdded={onChanged} />}
    </>
  );
}
