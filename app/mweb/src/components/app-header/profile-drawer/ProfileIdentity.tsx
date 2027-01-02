import type { ReactNode } from 'react';
import { spacing } from '@duncit/auth-tokens';
import { Avatar, Box, ButtonBase, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';

interface ProfileIdentityProps {
  me: {
    profile_photo?: string | null;
    first_name?: string | null;
    full_name?: string | null;
    email?: string | null;
  } | null;
  onClick: () => void;
  /** A partner's "Using Duncit as" list, ending the card. */
  studios?: ReactNode;
  /** The completion nudge, drawn under the identity row in the same card. */
  children?: ReactNode;
}

const AVATAR = 52;

/** The profile card — a round avatar, the name at 18/600 and the email muted
 * under it, with a chevron; that row opens the social profile. `children` (the
 * completion nudge) sits under it in the same card, as its own control rather
 * than inside the row's button. A partner's card ends in `studios`. Native twin:
 * Sidebar/SidebarProfileIdentity. */
export default function ProfileIdentity({ me, onClick, studios, children }: Readonly<ProfileIdentityProps>) {
  const { t } = useTranslation();
  const initial = (me?.first_name?.[0] ?? me?.full_name?.[0] ?? 'U').toUpperCase();
  return (
    <Box sx={{ px: `${spacing.screen}px`, pb: 2 }}>
      <Box data-testid="sidebar-profile-card" sx={{ ...SURFACE_SX, overflow: 'hidden' }}>
        <Box sx={{ p: 2 }}>
          <ButtonBase
            data-testid="sidebar-identity"
            onClick={onClick}
            sx={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 1.75,
              textAlign: 'left',
              borderRadius: 2,
            }}
            aria-label={t('mweb.common.openYourProfile')}
            aria-describedby="sidebar-identity-name"
          >
            <Avatar
              alt=""
              src={me?.profile_photo || undefined}
              sx={{
                width: AVATAR,
                height: AVATAR,
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                fontSize: 20,
                fontWeight: 600,
              }}
            >
              {initial}
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography id="sidebar-identity-name" noWrap sx={{ fontSize: 18, fontWeight: 600, lineHeight: 1.25 }}>
                {me?.full_name ?? 'User'}
              </Typography>
              {me?.email && (
                <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary', display: 'block' }}>
                  {me.email}
                </Typography>
              )}
            </Box>
            <ChevronRightIcon aria-hidden sx={{ fontSize: 22, color: 'text.secondary' }} />
          </ButtonBase>
          {children}
        </Box>
        {studios}
      </Box>
    </Box>
  );
}
