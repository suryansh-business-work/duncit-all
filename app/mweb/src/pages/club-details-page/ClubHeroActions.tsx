import { CircularProgress, Stack } from '@mui/material';
import { MEDIA_SCRIM } from '@duncit/utils';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import ShareIcon from '@mui/icons-material/ShareRounded';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';

/** The dark disc every control over the hero photo sits on — a black scrim
 * over media, legible on any photo in either theme. */
const ROUND_SX = {
  width: 40,
  height: 40,
  minHeight: 40,
  bgcolor: MEDIA_SCRIM.control,
  color: 'common.white',
  backdropFilter: 'blur(6px)',
  '&:hover': { bgcolor: MEDIA_SCRIM.text },
};

interface Props {
  saved: boolean;
  saveLoading?: boolean;
  onBack: () => void;
  onToggleSave: () => void;
  onShare: () => void;
}

/** Back on the left; Save and Share on the right — round 40px controls over the
 * hero. Joining and the club chat are in the bar under the page. */
export default function ClubHeroActions({ saved, saveLoading, onBack, onToggleSave, onShare }: Readonly<Props>) {
  const { t } = useTranslation();
  const savedIcon = saved ? <BookmarkIcon fontSize="small" /> : <BookmarkBorderIcon fontSize="small" />;
  return (
    <Stack
      data-testid="club-hero-actions"
      direction="row"
      sx={{
        alignItems: "center",
        justifyContent: "space-between",
        position: 'absolute',
        top: 'calc(env(safe-area-inset-top) + 12px)',
        left: 12,
        right: 12,
        zIndex: 2,
        pointerEvents: 'none',
        '& > *': { pointerEvents: 'auto' }
      }}>
      <DuncitIconButton data-testid="detail-back" onClick={onBack} aria-label={t('mweb.common.back')} sx={ROUND_SX}>
        <ArrowBackIcon fontSize="small" />
      </DuncitIconButton>
      <Stack direction="row" spacing={1} sx={{
        alignItems: "center"
      }}>
        <DuncitIconButton
          data-testid="club-hero-save"
          aria-label={saved ? 'Saved' : 'Save'}
          onClick={onToggleSave}
          disabled={saveLoading}
          sx={ROUND_SX}
        >
          {saveLoading ? <CircularProgress size={18} color="inherit" /> : savedIcon}
        </DuncitIconButton>
        <DuncitIconButton data-testid="hb-share" aria-label={t('mweb.common.share')} onClick={onShare} sx={ROUND_SX}>
          <ShareIcon fontSize="small" />
        </DuncitIconButton>
      </Stack>
    </Stack>
  );
}
