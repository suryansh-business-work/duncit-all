import { useMemo, useState } from 'react';
import { Text, YStack } from 'tamagui';
import {
  loginDeviceLabel,
  loginMethodLabel,
  loginPlaceLabel,
  loginSurfaceLabel,
} from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import type { LoginActivity, LoginActivityEntry } from '@/features/profile/profile.types';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';

/** How many sign-ins show at a time. */
const PAGE = 20;

/** What the portal's table searches: where, on what, signed in to what, and from which address. */
const searchText = (t: Translate, row: LoginActivityEntry): string =>
  [loginPlaceLabel(t, row), loginDeviceLabel(t, row), loginSurfaceLabel(t, row), row.ip ?? '']
    .join(' ')
    .toLowerCase();

function Line({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <Text fontSize="$2">
      <Text fontSize="$2" color="$muted">{`${label}: `}</Text>
      {value}
    </Text>
  );
}

function SignInRow({ row }: Readonly<{ row: LoginActivityEntry }>) {
  const { t } = useTranslation();
  return (
    <YStack {...SURFACE} gap="$1" testID={`login-activity-${row.id}`}>
      <Text fontWeight="600">{displayDateTime(row.signed_in_at)}</Text>
      <Line
        label={t('shell.profile.activity.colMethod')}
        value={loginMethodLabel(t, row.provider)}
      />
      <Line label={t('shell.profile.activity.colLocation')} value={loginPlaceLabel(t, row)} />
      <Line label={t('shell.profile.activity.colDevice')} value={loginDeviceLabel(t, row)} />
      <Line label={t('shell.profile.activity.colSignedInOn')} value={loginSurfaceLabel(t, row)} />
      <Line
        label={t('shell.profile.activity.colIp')}
        value={row.ip ?? t('shell.profile.activity.unknown')}
      />
    </YStack>
  );
}

/** Every sign-in still within the retention window, newest first: when, how, where and on what. */
export function LoginHistoryCard({ history }: Readonly<{ history: LoginActivity }>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const matches = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return history.entries.filter((row) => searchText(t, row).includes(needle));
  }, [history.entries, search, t]);

  return (
    <Card title={t('shell.profile.activity.historyTitle')} testID="profile-login-history">
      <Text color="$muted" fontSize="$2">
        {t('shell.profile.activity.historyHint', { vars: { days: history.retention_days } })}
      </Text>
      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t('shell.profile.activity.search')}
        testID="login-activity-search"
      />
      {matches.length === 0 ? (
        <StateView empty={t('shell.profile.activity.empty')} emptyIcon="history" />
      ) : null}
      {matches.slice(0, shown).map((row) => (
        <SignInRow key={row.id} row={row} />
      ))}
      {matches.length > shown ? (
        <DuncitButton
          label={t('crmApp.leads.loadMore')}
          onPress={() => setShown((count) => count + PAGE)}
          variant="outline"
          fullWidth
          testID="login-activity-more"
        />
      ) : null}
    </Card>
  );
}
