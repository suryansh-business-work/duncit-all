import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import FormDialog from '../settings/forms/FormDialog';
import { AccountFormBody, BLANK_ACCOUNT, homesOf, type AccountForm, type AccountHome } from './account';
import { VAULT_APPLICATIONS } from './queries';
import { useAccountWrites } from './useAccountWrites';

/** Where a new account belongs, as a link chose it. */
export interface AccountPreset {
  key: string;
  environment: string;
}

interface Props {
  /** From the link an assistant handed over; the person still checks it and types the details. */
  preset?: AccountPreset | null;
  onClose: () => void;
  onSaved: () => void;
}

/** An application that went away while the form was open: the server says so. */
const NO_HOME: AccountHome = { key: '', environment: 'STAGING' };

/** A new account. It belongs to the person who makes it, until its access is changed. */
export default function NewAccountDialog({ preset = null, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy, create } = useAccountWrites();
  const { data, loading, error } = useQuery(VAULT_APPLICATIONS, { fetchPolicy: 'cache-and-network' });
  const applications = data?.simulatorApplications;
  const homes = useMemo(() => homesOf(applications ?? [], t), [applications, t]);
  const initial = useMemo(() => {
    const home = preset ? homes.find(({ key, environment }) => key === preset.key && environment === preset.environment) : undefined;
    return home ? { ...BLANK_ACCOUNT, application_id: home.id } : BLANK_ACCOUNT;
  }, [homes, preset]);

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
        {applications && <AccountFormBody initial={initial} creating applications={homes} busy={busy} onSubmit={save} onCancel={onClose} />}
      </QueryGuard>
    </FormDialog>
  );
}
