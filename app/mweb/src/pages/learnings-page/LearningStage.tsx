import { Box, CircularProgress } from '@mui/material';
import { alpha } from '@mui/material/styles';
import PlayArrowIcon from '@mui/icons-material/PlayArrowRounded';
import ReplayIcon from '@mui/icons-material/ReplayRounded';
import { useTranslation } from '../../i18n/useTranslation';
import type { LearningCard } from './queries';
import type { useLearningPlayer } from './useLearningPlayer';

interface Props {
  card: LearningCard;
  /** The file to play, in the language it is heard in; undefined while too far away to load. */
  src: string | undefined;
  player: ReturnType<typeof useLearningPlayer>;
  /** The browser is holding sound back: a tap brings the sound, it does not pause. */
  soundBlocked: boolean;
  onUnblockSound: () => void;
}

const COVER_SX = { position: 'absolute', inset: 0, width: '100%', height: '100%' } as const;

/** Most Learnings are recorded 9:16; the picture's box has that shape, up to the card's height. */
const PICTURE_SX = { position: 'absolute', top: 0, left: 0, width: '100%', aspectRatio: '9 / 16', maxHeight: '100%', objectFit: 'contain' } as const;

/** The big button in the middle: play while paused, again at the end or after a failure, nothing while it plays. */
function CenterIcon({ player }: Readonly<{ player: Props['player'] }>) {
  if (player.failed || player.ended) return <ReplayIcon sx={{ fontSize: 44 }} />;
  if (player.buffering && player.playing) return <CircularProgress size={44} sx={{ color: 'common.white' }} />;
  return player.playing ? null : <PlayArrowIcon sx={{ fontSize: 52 }} />;
}

/**
 * The picture and the one tap target over it. The whole video is always on
 * screen — never cropped — starting at the very top of the card, so the space a
 * tall phone leaves is under it, where the controls are. Native twin: TutorialVideo.
 */
export default function LearningStage({ card, src, player, soundBlocked, onUnblockSound }: Readonly<Props>) {
  const { t } = useTranslation();
  // Anywhere else the tap plays the video, and that brings the sound back by itself.
  const tapUnblocks = soundBlocked && player.playing;
  const label = () => {
    if (tapUnblocks) return t('mweb.tutorials.tapForSound');
    if (player.failed) return t('mweb.tutorials.retry');
    if (player.ended) return t('mweb.tutorials.replay');
    return player.playing ? t('mweb.tutorials.pause') : t('mweb.tutorials.play');
  };
  return (
    <>
      <Box
        ref={player.ref}
        component="video"
        data-testid={`learning-video-${card.id}`}
        src={src}
        // Not over a video that is only changing its language.
        poster={player.position > 0 ? undefined : card.thumbnail_url || undefined}
        aria-label={t('mweb.tutorials.videoLabel', { vars: { title: card.title } })}
        muted
        playsInline
        preload={src ? 'auto' : 'none'}
        {...player.handlers}
        sx={PICTURE_SX}
      />
      <Box
        component="button"
        type="button"
        data-testid={`learning-toggle-${card.id}`}
        aria-label={label()}
        onClick={tapUnblocks ? onUnblockSound : player.toggle}
        sx={{ ...COVER_SX, border: 0, p: 0, display: 'grid', placeItems: 'center', bgcolor: 'transparent', color: 'common.white', cursor: 'pointer' }}
      >
        <Box
          aria-hidden
          sx={(theme) => ({
            width: 76,
            height: 76,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            bgcolor: player.playing ? 'transparent' : alpha(theme.palette.common.black, 0.45),
          })}
        >
          <CenterIcon player={player} />
        </Box>
      </Box>
      {player.failed && (
        <Box role="alert" sx={(theme) => ({ position: 'absolute', left: 16, right: 16, top: 16, p: 1.5, borderRadius: 2, textAlign: 'center', color: 'common.white', bgcolor: alpha(theme.palette.common.black, 0.6) })}>
          {t('mweb.tutorials.videoFailed')}
        </Box>
      )}
    </>
  );
}
