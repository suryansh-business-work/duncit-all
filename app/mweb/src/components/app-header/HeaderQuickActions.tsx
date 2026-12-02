import { Avatar, Badge, Box, Tooltip } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import HeaderNotificationsBell from './HeaderNotificationsBell';
import HeaderSearchButton from './HeaderSearchButton';
import { HEADER_ROUND_BUTTON_SX } from './headerButtonSx';
import { initials, normalizeMe } from '@duncit/user-core';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** Pod and club search: the USER studio only. */
  showSearch: boolean;
  /** In a partner studio: its Options path, so the search button searches the Studio. */
  studioSearchPath?: string | null;
  locationId: string;
  zoneName: string;
  onToast: (t: { title?: string; body?: string } | null) => void;
  // `user_id` is what `normalizeMe` keys on — an account without one is a
  // malformed answer, not an anonymous visitor, and the avatar falls back.
  me?: {
    user_id?: string | null;
    full_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    profile_photo?: string | null;
  } | null;
  onOpenMenu: () => void;
}

/**
 * The header's right-side cluster: 40px round surface actions — Search,
 * Alerts — then the avatar with its online dot. Each carries its name as an
 * aria-label; there are no captions under them. Extracted from AppHeader
 * (which is over the line cap) and keeps every tour anchor in place.
 *
 * The cart used to sit between them and no longer does: it is a bottom-bar
 * destination now, so the header would have been a second door to the same
 * page, appearing and disappearing as the basket filled.
 */
export default function HeaderQuickActions({
  showSearch,
  studioSearchPath,
  locationId,
  zoneName,
  onToast,
  me,
  onOpenMenu,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      {showSearch || studioSearchPath ? (
        <HeaderSearchButton
          locationId={locationId}
          zoneName={zoneName}
          studioPath={showSearch ? null : studioSearchPath}
        />
      ) : null}
      <Box data-tour="home-notifications" component="span" sx={{ display: 'inline-flex' }}>
        <HeaderNotificationsBell onToast={onToast} />
      </Box>
      <Tooltip title={me?.full_name ?? 'Account'}>
        <DuncitIconButton
          data-testid="account-button"
          onClick={onOpenMenu}
          data-tour="home-profile"
          sx={HEADER_ROUND_BUTTON_SX}
          aria-label={t('mweb.common.openAccountMenu')}
        >
          <Badge
            overlap="circular"
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            variant="dot"
            sx={{
              '& .MuiBadge-dot': {
                bgcolor: 'success.main',
                border: '2px solid',
                borderColor: 'background.paper',
                width: 11,
                height: 11,
                borderRadius: '50%',
              },
            }}
          >
            <Avatar
              data-testid="account-avatar-image"
              alt=""
              src={me?.profile_photo || undefined}
              sx={{
                width: 34,
                height: 34,
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {initials(normalizeMe(me))}
            </Avatar>
          </Badge>
        </DuncitIconButton>
      </Tooltip>
    </>
  );
}
