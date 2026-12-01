import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import FormDialog from '../settings/forms/FormDialog';
import { AccountFormBody, BLANK_ACCOUNT, homesOf, type AccountForm, type AccountHome } from './account';
import { VAULT_APPLICATIONS } from './queries';
import { useAccountWrites } from './useAccountWrites';

interface Props {
  onClose: () => void;
  onSaved: () => void;
}

/** An application that went away while the form was open: the server says so. */
const NO_HOME: AccountHome = { key: '', environment: 'STAGING' };

/** A new account. It belongs to the person who makes it, until its access is changed. */
export default function NewAccountDialog({ onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy, create } = useAccountWrites();
  const { data, loading, error } = useQuery(VAULT_APPLICATIONS, { fetchPolicy: 'cache-and-network' });
  const applications = data?.simulatorApplications;
  const homes = useMemo(() => homesOf(applications ?? [], t), [applications, t]);

  const save = async (values: AccountForm) => {
    const home = homesOf(applications ?? [], t).find(({ id }) => id === values.application_id) ?? NO_HOME;
    const saved = await create(values, home);
    if (!saved) return;
    onSaved();
    onClose();
  };

  return (
    <FormDialog title={t('simulatorAdmin.vault.newTitle')} busy={busy} maxWidth="md" onClose={onClose}>
      <QueryGuard
        loading={loading && !applications}
        error={applications ? undefined : error}
        errorText={error && parseApiError(error)}
        notFound={applications?.length === 0}
        notFoundText={t('simulatorAdmin.vault.noApplications')}
      >
        {applications && <AccountFormBody initial={BLANK_ACCOUNT} creating applications={homes} busy={busy} onSubmit={save} onCancel={onClose} />}
      </QueryGuard>
    </FormDialog>
  );
}
