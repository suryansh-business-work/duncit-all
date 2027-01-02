import { CircularProgress, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ShareIcon from '@mui/icons-material/Share';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import { spacing } from '@duncit/auth-tokens';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  onBack: () => void;
  saved: boolean;
  saveLoading?: boolean;
  onToggleSave: () => void;
  onShare: () => void;
}

/** A 48px round surface button over the photo. */
const roundBtn = {
  width: 48,
  height: 48,
  minHeight: 48,
  bgcolor: 'background.paper',
  color: 'text.primary',
  '&:hover': { bgcolor: 'background.paper' },
};

/**
 * The pod page's controls over its cover: Back on the left, Save and Share on
 * the right, each a round surface button so it reads on any picture. Native
 * twin: components/details/DetailHero.
 */
export default function HeroOverlayActions({ onBack, saved, saveLoading, onToggleSave, onShare }: Readonly<Props>) {
  const { t } = useTranslation();
  const savedIcon = saved ? (
    <BookmarkIcon sx={{ color: 'accent.main' }} />
  ) : (
    <BookmarkBorderIcon />
  );
  const saveLabel = saved ? t('mweb.podDetails.saved') : t('mweb.podDetails.save');
  return (
    <Stack
      direction="row"
      data-testid="hero-overlay-actions"
      sx={{
        position: 'absolute',
        top: 16,
        left: spacing.screen,
        right: spacing.screen,
        zIndex: 2,
        alignItems: 'center',
        justifyContent: 'space-between',
        pointerEvents: 'none',
        '& button': { pointerEvents: 'auto' },
      }}
    >
      <DuncitIconButton
        onClick={onBack}
        aria-label={t('mweb.podDetails.back')}
        data-testid="detail-back"
        sx={roundBtn}
      >
        <ArrowBackIcon />
      </DuncitIconButton>
      <Stack direction="row" spacing={1}>
        <DuncitIconButton
          aria-label={saveLabel}
          onClick={onToggleSave}
          disabled={saveLoading}
          data-testid="pod-save"
          sx={roundBtn}
        >
          {saveLoading ? <CircularProgress size={18} color="inherit" /> : savedIcon}
        </DuncitIconButton>
        <DuncitIconButton
          aria-label={t('mweb.podDetails.share')}
          onClick={onShare}
          data-testid="pod-share"
          sx={roundBtn}
        >
          <ShareIcon />
        </DuncitIconButton>
      </Stack>
    </Stack>
  );
}
