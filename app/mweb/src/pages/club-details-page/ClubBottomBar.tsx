import CheckIcon from '@mui/icons-material/CheckRounded';
import ChatIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import PersonAddIcon from '@mui/icons-material/PersonAddAlt';
import { Box, Stack } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { DuncitButton } from '@duncit/buttons';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import { AIRY } from '../../components/ui-standard';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  following: boolean;
  onToggleFollow: () => void;
  onOpenChat: () => void;
}

const SOFT_SX = { bgcolor: 'action.hover', color: 'text.primary', '&:hover': { bgcolor: 'action.selected' } } as const;

/** Join the club — and, once joined, its chat — pinned above the bottom nav.
 * Native twin: ClubBottomBar. */
export default function ClubBottomBar({ following, onToggleFollow, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box
      data-testid="club-bottom-bar"
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 'var(--duncit-bottom-nav-height, 72px)',
        zIndex: (theme) => theme.zIndex.appBar + 1,
      }}
    >
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          maxWidth: APP_SHELL_MAX_WIDTH,
          mx: 'auto',
          boxSizing: 'border-box',
          py: 1.5,
          px: AIRY.gutter,
          bgcolor: 'background.paper',
          boxShadow: (theme) => `0 -4px 16px ${alpha(theme.palette.common.black, 0.06)}`,
        }}
      >
        {following && (
          <DuncitButton data-testid="club-hero-chat" startIcon={<ChatIcon />} onClick={onOpenChat} sx={{ ...SOFT_SX, flexShrink: 0, px: 2.5 }}>
            {t('mweb.clubDetails.clubChat')}
          </DuncitButton>
        )}
        <DuncitButton
          fullWidth
          data-testid="club-follow"
          data-tour="club-follow"
          variant={following ? 'text' : 'contained'}
          aria-pressed={following}
          startIcon={following ? <CheckIcon /> : <PersonAddIcon />}
          onClick={onToggleFollow}
          sx={following ? SOFT_SX : undefined}
        >
          {following ? t('mweb.home.joinedClub') : t('mweb.home.joinClub')}
        </DuncitButton>
      </Stack>
    </Box>
  );
}
