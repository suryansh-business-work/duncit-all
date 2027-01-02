import type { ReactNode } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import AppsIcon from '@mui/icons-material/Apps';
import DevicesIcon from '@mui/icons-material/Devices';
import InsightsIcon from '@mui/icons-material/Insights';
import LogoutIcon from '@mui/icons-material/Logout';
import MonitorIcon from '@mui/icons-material/Monitor';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import ReviewsIcon from '@mui/icons-material/Reviews';
import TuneIcon from '@mui/icons-material/Tune';
import VideocamIcon from '@mui/icons-material/Videocam';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import { useNavigate } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { useUserData } from '@duncit/user-context';
import { studioMoreRows, venueSmartFlagReader, type StudioMoreRow } from '@duncit/utils';
import { RISE_CHILDREN_SX } from '../components/motion/riseChildren';
import { AIRY } from '../components/ui-standard';
import { usePublicFeatureFlags } from '../hooks/useFeatureFlag';
import { SURFACE_SX } from '../theme';
import { useUserInfo } from '../user-info/useUserInfo';
import { studioRoutePath, studioTabPath } from './studioPaths';
import { useStudioCopy } from './useStudioCopy';
import IconDisc from './IconDisc';

interface Row {
  testId: string;
  icon: ReactNode;
  label: string;
  hint?: string;
  path: string;
}

/** A card of rows, each opening its page. */
function RowList({ rows }: Readonly<{ rows: readonly Row[] }>) {
  const navigate = useNavigate();
  return (
    <Box sx={{ ...SURFACE_SX, borderRadius: AIRY.radius, overflow: 'hidden', ...RISE_CHILDREN_SX }}>
      {rows.map((row) => (
        <ButtonBase key={row.testId} data-testid={row.testId} onClick={() => navigate(row.path)} sx={{ width: '100%', minHeight: 68, px: 2, py: 1.5, gap: 2, textAlign: 'left', '& + &': { borderTop: 1, borderColor: 'divider' } }}>
          <IconDisc>{row.icon}</IconDisc>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 600, lineHeight: '24px' }}>{row.label}</Typography>
            {row.hint ? <Typography sx={{ fontSize: 13, lineHeight: '20px', color: 'text.secondary' }}>{row.hint}</Typography> : null}
          </Box>
          <ChevronRightIcon aria-hidden sx={{ color: 'text.secondary' }} />
        </ButtonBase>
      ))}
    </Box>
  );
}

const headingSx = { fontSize: 24, fontWeight: 700, lineHeight: '32px' } as const;

const ACCOUNT_ROWS = [
  { key: 'account', path: '/account', labelKey: 'studioApp.account.profile', icon: <ManageAccountsIcon /> },
  { key: 'verification', path: '/verification', labelKey: 'mweb.studioOptions.verification', icon: <VerifiedUserIcon /> },
  { key: 'wallet', path: '/host/wallet', labelKey: 'mweb.studioOptions.withdrawal', icon: <AccountBalanceWalletIcon /> },
  { key: 'support', path: '/support', labelKey: 'studioApp.account.help', icon: <SupportAgentIcon /> },
];

/** Who is signed in, the account's own pages, and sign out. Native twin: studio/screens/AccountTab. */
export function StudioAccount() {
  const { t } = useStudioCopy();
  const { me } = useUserInfo();
  const { logout } = useUserData();
  return (
    <Stack spacing={3} data-testid="studio-account">
      <Stack spacing={0.5}>
        <Typography component="h2" sx={headingSx}>
          {t('studioApp.account.title')}
        </Typography>
        {me?.full_name ? (
          <Typography data-testid="studio-account-name" sx={{ fontSize: 14, color: 'text.secondary' }}>
            {me.full_name}
          </Typography>
        ) : null}
      </Stack>
      <RowList rows={ACCOUNT_ROWS.map((row) => ({ testId: `studio-account-${row.key}`, icon: row.icon, label: t(row.labelKey), path: row.path }))} />
      <DuncitButton data-testid="studio-account-sign-out" variant="outlined" color="error" startIcon={<LogoutIcon />} onClick={() => logout()}>
        {t('studioApp.account.signOut')}
      </DuncitButton>
      <Typography data-testid="studio-account-version" sx={{ fontSize: 12, textAlign: 'center', color: 'text.secondary' }}>
        {t('studioApp.account.version', { vars: { version: __APP_VERSION__ } })}
      </Typography>
    </Stack>
  );
}

const MORE_ICONS: Readonly<Record<StudioMoreRow['icon'], ReactNode>> = {
  monitor: <MonitorIcon />,
  videocam: <VideocamIcon />,
  devices: <DevicesIcon />,
  insights: <InsightsIcon />,
  reviews: <ReviewsIcon />,
  tune: <TuneIcon />,
  'workspace-premium': <WorkspacePremiumIcon />,
  apps: <AppsIcon />,
  'person-outline': <PersonOutlineIcon />,
};

/** Venue Smart's More: the switched-on settings, then the plan, Venue Studio's options and the account. Native twin: studio/screens/MoreTab. */
export function StudioMore() {
  const { t } = useStudioCopy();
  const isOn = venueSmartFlagReader(usePublicFeatureFlags());
  const rows = studioMoreRows(isOn).map(({ key, labelKey, hintKey, icon, target }) => ({
    testId: `venue-smart-more-${key}`,
    icon: MORE_ICONS[icon],
    label: t(labelKey),
    hint: t(hintKey),
    path: 'tab' in target ? studioTabPath('VENUE', target.tab) : studioRoutePath('VENUE', target.stack),
  }));
  return (
    <Stack spacing={3} data-testid="venue-smart-more">
      <Typography component="h2" sx={headingSx}>
        {t('venueSmart.more.heading')}
      </Typography>
      <RowList rows={rows} />
    </Stack>
  );
}
