import { useQuery } from '@apollo/client/react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useUserData } from '@duncit/user-context';
import { toGenderValue, toPetOwnerValue } from '@duncit/utils';
import { Alert, CircularProgress, Snackbar, Stack } from '@mui/material';
import BadgeIcon from '@mui/icons-material/Badge';
import GroupIcon from '@mui/icons-material/Group';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import VpnKeyIcon from '@mui/icons-material/VpnKey';
import AccountDetailsCard from './account-page/AccountDetailsCard';
import AccountHealthSummary from './account-page/AccountHealthSummary';
import AccountProfileHeader from './account-page/AccountProfileHeader';
import EditAccountDialog from './account-page/EditAccountDialog';
import { toDobInput } from './account-page/account-edit';
import PrivacyToggleCard from './account-page/PrivacyToggleCard';
import AttendeeNameCard from './account-page/AttendeeNameCard';
import SecuritySection from './account-page/SecuritySection';
import BrandSocialSection from './account-page/BrandSocialSection';
import ConnectedAccountsSection from './account-page/ConnectedAccountsSection';
import LanguageRow from './account-page/LanguageRow';
import CompletionMeter from './account-page/CompletionMeter';
import SettingsGroup from './account-page/SettingsGroup';
import SettingsRow from './account-page/SettingsRow';
import SettingsSheetRow from './account-page/SettingsSheetRow';
import CommPreferenceEntryCard from './account-page/comm-preference';
import PrivacyDataEntryCard from './account-page/PrivacyDataEntryCard';
import PageHeader from '../components/PageHeader';
import { MY_ACCOUNT_HEALTH, type HealthScore } from '../components/health/queries';
import { useGoBack } from '../hooks/useGoBack';
import { useUserInfo } from '../user-info/useUserInfo';
import { useTranslation } from '../i18n/useTranslation';

export default function AccountPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const goBack = useGoBack();
  // The profile comes from USER_INFO in the cache; every save below re-reads
  // it through the provider, which is the one moment it is asked for again.
  const { logout: ctxLogout, refetch, error } = useUserData();
  const { me, loading } = useUserInfo();
  const { data: healthData } = useQuery<{ myAccountHealth: HealthScore }>(MY_ACCOUNT_HEALTH, {
    fetchPolicy: 'cache-and-network',
  });
  const health = healthData?.myAccountHealth ?? null;
  const [editOpen, setEditOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);

  const openEdit = () => setEditOpen(true);

  // Only a first load with nothing cached shows the spinner — `loading` alone is
  // also true on a cached revisit and on every refetch (see PodDetailsPage).
  if (loading) {
    return (
      <Stack
        data-testid="account-loading"
        sx={{
          alignItems: "center",
          p: 6
        }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  }
  if (!me) {
    return <Alert data-testid="account-error" severity="error">{error?.message ?? 'Unable to load profile'}</Alert>;
  }

  // One order on both apps (rule 27): who you are, your details, how the
  // account is doing, then the settings, with log out last.
  return (
    <Stack data-testid="account-screen" spacing={3} sx={{ maxWidth: 720, mx: 'auto', pb: 3 }}>
      <PageHeader testId="account-top-bar" title={t('mweb.account.profileSettings')} onBack={goBack} centred />
      <AccountProfileHeader me={me} onEdit={openEdit} onChanged={() => refetch()} />
      <CompletionMeter profile={me} onFinish={openEdit} />
      <AccountDetailsCard me={me} onEdit={openEdit} />

      <SettingsGroup title={t('mweb.account.groupAccount')}>
        {health && <AccountHealthSummary health={health} onOpen={() => navigate('/account/health')} />}
        <PrivacyToggleCard visibility={me.profile_visibility} onChanged={() => refetch()} />
        <SettingsSheetRow
          testId="settings-attendee-name"
          icon={<BadgeIcon />}
          title={t('mweb.account.attendeeName.title')}
          subtitle={t('mweb.account.attendeeName.hint')}
        >
          <AttendeeNameCard />
        </SettingsSheetRow>
      </SettingsGroup>

      <SettingsGroup title={t('mweb.account.preferences')}>
        <LanguageRow />
        {/* One row, not three cards: the channels and every switch on them
            live behind it, on /account/communication. */}
        <CommPreferenceEntryCard />
      </SettingsGroup>

      <SettingsGroup title={t('mweb.account.groupSecurity')}>
        <SettingsSheetRow
          testId="settings-connected"
          icon={<GroupIcon />}
          title={t('mweb.account.connected.title')}
          subtitle={t('mweb.account.connectedHint')}
        >
          <ConnectedAccountsSection />
        </SettingsSheetRow>
        <SettingsSheetRow
          testId="settings-security"
          icon={<VpnKeyIcon />}
          title={t('mweb.account.securityTitle')}
          subtitle={t('mweb.account.securityHint')}
        >
          <SecuritySection />
        </SettingsSheetRow>
        <PrivacyDataEntryCard />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          testId="account-logout"
          icon={<LogoutIcon />}
          tone="danger"
          title={t('mweb.common.logout')}
          onClick={() => ctxLogout()}
        />
      </SettingsGroup>
      <BrandSocialSection />
      <EditAccountDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        initial={{
          username: me.username || '',
          first_name: me.first_name || '',
          last_name: me.last_name || '',
          bio: me.bio || '',
          gender: toGenderValue(me.gender),
          pet_owner: toPetOwnerValue(me.is_pet_owner),
          dob: toDobInput(me.dob),
          city: me.city || '',
          state: me.state || '',
          country: me.country || '',
          address_line1: me.address?.line1 || '',
          address_line2: me.address?.line2 || '',
          address_landmark: me.address?.landmark || '',
          address_city: me.address?.city || '',
          address_state: me.address?.state || '',
          address_pincode: me.address?.pincode || '',
          address_country: me.address?.country || '',
        }}
        contacts={{
          email: me.email,
          phone_extension: me.phone_extension,
          phone_number: me.phone_number,
          is_phone_verified: me.is_phone_verified,
          whatsapp_extension: me.whatsapp_extension,
          whatsapp_number: me.whatsapp_number,
          whatsapp_verified_at: me.whatsapp_verified_at,
        }}
        onSaved={() => {
          refetch();
          setSavedOpen(true);
        }}
      />
      <Snackbar
        data-testid="account-page-saved-snackbar"
        open={savedOpen}
        autoHideDuration={3000}
        onClose={() => setSavedOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert data-testid="profile-saved" severity="success" variant="filled" onClose={() => setSavedOpen(false)}>
          Profile updated
        </Alert>
      </Snackbar>
    </Stack>
  );
}
