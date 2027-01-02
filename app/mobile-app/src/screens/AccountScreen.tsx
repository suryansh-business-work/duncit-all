import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import {
  AccountHealthCard,
  AccountInfoRow,
  AccountProfileHeader,
  CompletionMeter,
  ConnectedAccountsSection,
  EditAccountDialog,
  LanguageRow,
  PrivacyDataEntryCard,
  PrivacyToggleCard,
  AttendeeNameCard,
  SecuritySection,
  SettingsGroup,
  SettingsRow,
  SettingsSheetRow,
} from '@/components/account';
import { BrandSocialRow } from '@/components/BrandSocialRow';
import { CommPreferenceEntryCard } from '@/components/comm-preference';
import { StackScreen } from '@/components/StackScreen';
import { DetailSkeleton } from '@/components/Skeleton';
import { useAccount } from '@/hooks/useAccount';
import { useLogout } from '@/hooks/useLogout';
import { fireAndForget } from '@/utils/fire-and-forget';
import { ProfileVisibility } from '@/generated/graphql/graphql';
import type { RootStackParamList } from '@/navigation/types';
import { formatDate } from '@/utils/date-format';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Profile Settings — RN twin of mWeb's AccountPage: identity header with photo/
 * share/edit, then grouped rows, with log out last. */
export function AccountScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { me, health, isLoading, error, setUsername, updateProfile, updateVisibility, refresh } =
    useAccount();
  const logout = useLogout();
  const [editOpen, setEditOpen] = useState(false);
  const openEdit = () => setEditOpen(true);

  const loaded =
    error || !me ? (
      <YStack
        flex={1}
        alignItems="center"
        justifyContent="center"
        padding={24}
        paddingHorizontal={spacing.screen}
      >
        <Text testID="account-error" role="alert" color="$muted">
          Unable to load profile.
        </Text>
      </YStack>
    ) : (
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          gap: 24,
          paddingBottom: 32,
        }}
      >
        {/* One order on both apps (rule 27): who you are, your details, how the
            account is doing, then the settings, with log out last. */}
        <AccountProfileHeader
          me={me}
          onEdit={openEdit}
          onChanged={() => {
            fireAndForget(refresh());
          }}
        />
        <CompletionMeter profile={me} onFinish={openEdit} />

        <SettingsGroup title={t('mweb.account.groupDetails')}>
          <AccountInfoRow
            icon="email"
            label={t('mweb.common.email')}
            value={me.email || '—'}
            verified={Boolean(me.is_email_verified)}
            onPress={openEdit}
          />
          <AccountInfoRow
            icon="phone"
            label={t('mweb.common.phone')}
            value={me.phone_number ? `${me.phone_extension || ''} ${me.phone_number}`.trim() : '—'}
            onPress={openEdit}
          />
          <AccountInfoRow
            icon="location-on"
            label={t('mweb.common.location')}
            value={[me.city, me.state, me.country].filter(Boolean).join(' · ') || '—'}
            onPress={openEdit}
          />
          <AccountInfoRow
            icon="cake"
            label={t('mweb.common.dateOfBirth')}
            value={me.dob ? formatDate(me.dob) : '—'}
            onPress={openEdit}
          />
        </SettingsGroup>

        <SettingsGroup title={t('mweb.account.groupAccount')}>
          {health ? (
            <AccountHealthCard
              health={health}
              onPress={() => navigation.navigate('AccountHealth')}
            />
          ) : null}
          <PrivacyToggleCard
            isPrivate={me.profile_visibility === ProfileVisibility.Private}
            onChange={updateVisibility}
          />
          <SettingsSheetRow
            testID="settings-attendee-name"
            icon="badge"
            title={t('mweb.account.attendeeName.title')}
            subtitle={t('mweb.account.attendeeName.hint')}
          >
            <AttendeeNameCard />
          </SettingsSheetRow>
        </SettingsGroup>

        <SettingsGroup title={t('mweb.account.preferences')}>
          <LanguageRow />
          {/* One row, not three cards: the channels and every switch on them
              live behind it. */}
          <CommPreferenceEntryCard onPress={() => navigation.navigate('CommPreference')} />
        </SettingsGroup>

        <SettingsGroup title={t('mweb.account.groupSecurity')}>
          <SettingsSheetRow
            testID="settings-connected"
            icon="group"
            title={t('mweb.account.connected.title')}
            subtitle={t('mweb.account.connectedHint')}
          >
            <ConnectedAccountsSection />
          </SettingsSheetRow>
          <SettingsSheetRow
            testID="settings-security"
            icon="vpn-key"
            title={t('mweb.account.securityTitle')}
            subtitle={t('mweb.account.securityHint')}
          >
            <SecuritySection />
          </SettingsSheetRow>
          <PrivacyDataEntryCard onPress={() => navigation.navigate('Privacy')} />
        </SettingsGroup>

        <SettingsGroup>
          <SettingsRow
            testID="account-logout"
            icon="logout"
            tone="danger"
            title={t('mweb.common.logout')}
            onPress={() => {
              fireAndForget(logout());
            }}
          />
        </SettingsGroup>
        <BrandSocialRow testID="account-brand-social" />
      </RefreshScrollView>
    );

  return (
    <StackScreen title={t('mweb.account.profileSettings')} testID="account-screen" centred>
      {isLoading && !me ? <DetailSkeleton testID="account-loading" /> : loaded}

      <EditAccountDialog
        open={editOpen}
        me={me}
        onClose={() => setEditOpen(false)}
        onSave={updateProfile}
        onSaveUsername={setUsername}
        // A proved contact change is already stored, so the account is
        // reloaded the moment it lands rather than waiting for a Save that
        // will not carry it.
        onContactChanged={() => {
          refresh().catch(() => undefined);
        }}
      />
    </StackScreen>
  );
}
