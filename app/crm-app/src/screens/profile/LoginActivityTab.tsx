import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { lastSignInVia } from '@duncit/utils';

import { Card } from '@/components/Card';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import type { ConnectedAccounts } from '@/features/profile/profile.types';
import { displayDateTime } from '@/features/reminders/reminderTime';
import {
  CrmAppMyConnectedAccountsDocument,
  CrmAppMyLoginActivityDocument,
} from '@/graphql/profile';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { LoginHistoryCard } from './LoginHistoryCard';

const NO_VARS = {};

/** The last sign-in, and the Gmail that also opens this account (linked from mWeb or the member app). */
function LastSignInCard({ accounts }: Readonly<{ accounts: ConnectedAccounts }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const via = lastSignInVia(t, accounts.last_login_provider);
  const last = accounts.last_login_at
    ? [
        t('shell.profile.security.lastSignIn', {
          vars: { when: displayDateTime(accounts.last_login_at) },
        }),
        via,
      ]
        .filter(Boolean)
        .join(' · ')
    : t('shell.profile.security.noSignIn');
  return (
    <Card title={t('shell.profile.security.activityTitle')} testID="profile-sign-in-activity">
      <Text testID="profile-last-sign-in">{last}</Text>
      <XStack gap="$2" alignItems="center">
        <MaterialCommunityIcons
          name="google"
          size={MOBILE.iconSm}
          color={theme.muted?.val}
          accessibilityElementsHidden
        />
        <Text flex={1} testID="profile-google-link">
          {accounts.google
            ? t('shell.profile.security.googleLinked', {
                vars: { email: accounts.google.google_email },
              })
            : t('shell.profile.security.googleNotLinked')}
        </Text>
      </XStack>
    </Card>
  );
}

/** The last sign-in, and every sign-in before it: when, how, roughly where and on what. */
export function LoginActivityTab() {
  const { t } = useTranslation();
  const accounts = useGqlQuery(CrmAppMyConnectedAccountsDocument, NO_VARS);
  const history = useGqlQuery(CrmAppMyLoginActivityDocument, NO_VARS);
  const reload = () =>
    fireAndForget(
      Promise.all([accounts.refetch(), history.refetch()]),
      logs.crmApp,
      'crm-app/LoginActivityTab',
      'refetch',
    );

  if (!accounts.data || !history.data) {
    return (
      <StateView
        loading={accounts.loading || history.loading}
        error={t('shell.profile.activity.loadFailed')}
        onRetry={reload}
      />
    );
  }
  return (
    <>
      <LastSignInCard accounts={accounts.data.myConnectedAccounts} />
      <LoginHistoryCard history={history.data.myLoginActivity} />
    </>
  );
}
