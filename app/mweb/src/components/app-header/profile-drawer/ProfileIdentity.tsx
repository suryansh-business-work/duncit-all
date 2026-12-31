import type { ReactNode } from 'react';
import { Avatar, Box, ButtonBase, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CheckIcon from '@mui/icons-material/Check';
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
  /** False inside a studio: the row then goes back to User mode. */
  inUserMode?: boolean;
  /** A partner's list of studios, ending the card. */
  studios?: ReactNode;
  /** The completion nudge, drawn under the identity row in the same card. */
  children?: ReactNode;
}

const AVATAR = 52;

/** The profile card — a round avatar, the name at 18/600 and the email muted
 * under it, with a chevron; that row opens the social profile. `children` (the
 * completion nudge) sits under it in the same card, as its own control rather
 * than inside the row's button. A partner's card ends in `studios`; the row then
 * stands for User mode, ticked while it is the one in effect. Native twin:
 * Sidebar/SidebarProfileIdentity. */
export default function ProfileIdentity({ me, onClick, inUserMode = true, studios, children }: Readonly<ProfileIdentityProps>) {
  const { t } = useTranslation();
  const user = t('mweb.studioMode.user');
  const subtitle = studios ? user : me?.email;
  const ticked = Boolean(studios) && inUserMode;
  const initial = (me?.first_name?.[0] ?? me?.full_name?.[0] ?? 'U').toUpperCase();
  return (
    <Box sx={{ px: 2, pb: 2 }}>
      <Box data-testid="sidebar-profile-card" sx={{ ...SURFACE_SX, overflow: 'hidden' }}>
        <Box sx={{ p: 2, bgcolor: (theme) => (ticked ? alpha(theme.palette.primary.main, 0.12) : undefined) }}>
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
            aria-label={inUserMode ? t('mweb.common.openYourProfile') : t('mweb.studioMode.switchTo', { vars: { mode: user } })}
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
              {subtitle && (
                <Typography noWrap sx={{ fontSize: 13, color: ticked ? 'text.primary' : 'text.secondary', display: 'block' }}>
                  {subtitle}
                </Typography>
              )}
            </Box>
            {!studios && <ChevronRightIcon sx={{ fontSize: 22, color: 'text.secondary' }} />}
            {ticked && <CheckIcon aria-hidden sx={{ color: 'accent.main' }} />}
          </ButtonBase>
          {children}
        </Box>
        {studios}
      </Box>
    </Box>
  );
}
