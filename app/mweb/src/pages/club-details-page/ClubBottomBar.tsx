import CheckIcon from '@mui/icons-material/CheckRounded';
import ChatIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import PersonAddIcon from '@mui/icons-material/PersonAddAlt';
import { DuncitButton } from '@duncit/buttons';
import PinnedBottomBar from '../../components/PinnedBottomBar';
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
    <PinnedBottomBar testId="club-bottom-bar">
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
    </PinnedBottomBar>
  );
}
