import { Box, CircularProgress } from '@mui/material';
import { alpha } from '@mui/material/styles';
import PlayArrowIcon from '@mui/icons-material/PlayArrowRounded';
import ReplayIcon from '@mui/icons-material/ReplayRounded';
import { videoSourceUrl } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { LearningCard } from './queries';
import type { useLearningPlayer } from './useLearningPlayer';

interface Props {
  card: LearningCard;
  player: ReturnType<typeof useLearningPlayer>;
  preload: boolean;
}

const COVER_SX = { position: 'absolute', inset: 0, width: '100%', height: '100%' } as const;

/** The big button in the middle: play while paused, again at the end or after a failure, nothing while it plays. */
function CenterIcon({ player }: Readonly<{ player: Props['player'] }>) {
  if (player.failed || player.ended) return <ReplayIcon sx={{ fontSize: 44 }} />;
  if (player.buffering && player.playing) return <CircularProgress size={44} sx={{ color: 'common.white' }} />;
  return player.playing ? null : <PlayArrowIcon sx={{ fontSize: 52 }} />;
}

/**
 * The picture and the one tap target over it. The whole video is always on
 * screen — never cropped — with its own cover blurred behind whatever the
 * video's shape leaves free.
 */
export default function LearningStage({ card, player, preload }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = () => {
    if (player.failed) return t('mweb.tutorials.retry');
    if (player.ended) return t('mweb.tutorials.replay');
    return player.playing ? t('mweb.tutorials.pause') : t('mweb.tutorials.play');
  };
  return (
    <>
      {card.thumbnail_url && (
        <Box component="img" src={card.thumbnail_url} alt="" aria-hidden sx={{ ...COVER_SX, objectFit: 'cover', opacity: 0.35, filter: 'blur(28px)', transform: 'scale(1.1)' }} />
      )}
      <Box
        ref={player.ref}
        component="video"
        data-testid={`learning-video-${card.id}`}
        src={preload ? videoSourceUrl(card.video_url) : undefined}
        poster={card.thumbnail_url || undefined}
        aria-label={t('mweb.tutorials.videoLabel', { vars: { title: card.title } })}
        muted
        playsInline
        preload={preload ? 'auto' : 'none'}
        {...player.handlers}
        sx={{ ...COVER_SX, objectFit: 'contain' }}
      />
      <Box
        component="button"
        type="button"
        data-testid={`learning-toggle-${card.id}`}
        aria-label={label()}
        onClick={player.toggle}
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
