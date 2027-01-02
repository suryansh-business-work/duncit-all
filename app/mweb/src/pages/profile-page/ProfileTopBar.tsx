import { Box, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SettingsIcon from '@mui/icons-material/Settings';
import { DuncitIconButton } from '@duncit/buttons';
import ProfileHandleLink from './ProfileHandleLink';
import { useGoBack } from '../../hooks/useGoBack';
import { useTranslation } from '../../i18n/useTranslation';

const ROUND_SX = { width: 48, height: 48, color: 'text.primary' } as const;

/** Back, the member's @handle (a tap copies its link) and Profile settings.
 * Native twin: components/profile/ProfileTopBar. */
export default function ProfileTopBar({
  username,
  onSettings,
}: Readonly<{ username: string | null; onSettings: () => void }>) {
  const { t } = useTranslation();
  const goBack = useGoBack();
  return (
    <Stack data-testid="profile-top-bar" direction="row" sx={{ alignItems: 'center' }}>
      <DuncitIconButton data-testid="profile-top-bar-back" onClick={goBack} sx={ROUND_SX} aria-label={t('mweb.common.goBack')}>
        <ArrowBackIcon fontSize="small" />
      </DuncitIconButton>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <ProfileHandleLink username={username} fallback={t('mweb.profile.screenTitle')} />
      </Box>
      <DuncitIconButton
        data-testid="profile-top-bar-settings"
        onClick={onSettings}
        sx={ROUND_SX}
        aria-label={t('mweb.profile.profileSettings')}
      >
        <SettingsIcon fontSize="small" />
      </DuncitIconButton>
    </Stack>
  );
}
