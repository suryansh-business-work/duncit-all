import { fireAndForget, logs } from '@duncit/logs';

import { StateView } from '@/components/StateView';
import { CrmAppMyConnectedAccountsDocument } from '@/graphql/profile';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { PasswordCard } from './PasswordCard';
import { SignOutEverywhereCard } from './SignOutEverywhereCard';
import { TwoFactorCard } from './TwoFactorCard';

const NO_VARS = {};

/** Password, two-factor and every open session. Sign-in history has its own tab. */
export function SecurityTab() {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppMyConnectedAccountsDocument, NO_VARS);
  const accounts = query.data?.myConnectedAccounts;
  const reload = () =>
    fireAndForget(query.refetch(), logs.crmApp, 'crm-app/SecurityTab', 'refetch');

  if (!accounts) {
    return (
      <StateView
        loading={query.loading}
        error={query.error ? t('shell.profile.security.loadFailed') : null}
        onRetry={reload}
      />
    );
  }
  return (
    <>
      <PasswordCard
        hasPassword={accounts.has_password}
        changedAt={accounts.password_changed_at}
        onChanged={reload}
      />
      <TwoFactorCard accounts={accounts} onChanged={reload} />
      <SignOutEverywhereCard />
    </>
  );
}
