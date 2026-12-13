import { useCallback, useRef } from 'react';
import { Box, Stack } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import { hasStartedTutorial, hasWatchedEnough, type TutorialMenuAction, type TutorialOptionFlags } from '@duncit/utils';
import LearningActionRail from './LearningActionRail';
import LearningCaption from './LearningCaption';
import LearningPlayerControls from './LearningPlayerControls';
import LearningSeekBar from './LearningSeekBar';
import LearningStage from './LearningStage';
import LearningSubtitle from './LearningSubtitle';
import { useLearningCaptions } from './useLearningCaptions';
import { useLearningFullscreen } from './useLearningFullscreen';
import { useLearningKeys } from './useLearningKeys';
import { useLearningPlayer } from './useLearningPlayer';
import type { LearningPlayerPrefs } from './useLearningPlayerPrefs';
import type { LearningCard } from './queries';

export interface LearningCardHandlers {
  onLike: (card: LearningCard) => void;
  onComments: (card: LearningCard) => void;
  onShare: (card: LearningCard) => void;
  onStarted: (card: LearningCard) => void;
  onWatched: (card: LearningCard) => void;
  onMenuAction: (action: TutorialMenuAction, card: LearningCard) => void;
}

interface Props extends LearningCardHandlers {
  card: LearningCard;
  topicLabel: string;
  options: TutorialOptionFlags;
  active: boolean;
  preload: boolean;
  soundOn: boolean;
  /** Subtitles and speed, shared by the whole reel. */
  prefs: LearningPlayerPrefs;
  onToggleSound: () => void;
  onSoundBlocked: () => void;
}

/** Bottom-up scrim so the white caption reads on any frame, in either theme. */
const scrim = (theme: Theme) =>
  `linear-gradient(to top, ${alpha(theme.palette.common.black, 0.8)} 0%, ${alpha(theme.palette.common.black, 0)} 45%)`;

/** The column the video and its overlay share: the whole card on a phone, and on a
 * wider screen — for a portrait video — 9:16 of the card's height, so the caption and
 * the actions stay beside the picture. */
const stageSx = (portrait: boolean) => ({
  position: 'relative',
  height: '100%',
  width: '100cqw',
  overflow: 'hidden',
  bgcolor: 'common.black',
  ...(portrait ? { '@container (min-width: 600px)': { width: 'min(100cqw, max(360px, calc(100cqh * 9 / 16)))' } } : {}),
});

/** One full-height Learnings reel: the whole video, its subtitles, caption, controls, seek bar and actions. Native twin: TutorialReel. */
export default function LearningReelCard(props: Readonly<Props>) {
  const { card, topicLabel, options, active, preload, soundOn, prefs, onToggleSound, onSoundBlocked, onStarted, onWatched } = props;
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const onProgress = useCallback(
    (position: number, duration: number) => {
      if (hasStartedTutorial(position)) onStarted(card);
      if (hasWatchedEnough(position, duration)) onWatched(card);
    },
    [card, onStarted, onWatched],
  );
  const onEnded = useCallback(() => onWatched(card), [card, onWatched]);
  const player = useLearningPlayer({ active, muted: !soundOn, rate: prefs.rate, onSoundBlocked, onProgress, onEnded });
  const duration = player.duration || card.duration_sec;
  const captions = useLearningCaptions({ id: card.id, active, position: player.position, preferred: prefs.captions, onChoose: prefs.setCaptions });
  const fullscreen = useLearningFullscreen(stage, player.ref);
  useLearningKeys(root, {
    active,
    position: player.position,
    duration,
    rate: prefs.rate,
    toggle: player.toggle,
    seek: player.seek,
    onRate: prefs.setRate,
    onToggleSound,
    onCycleCaptions: captions.cycle,
    onFullscreen: fullscreen.toggle,
  });

  return (
    <Box
      ref={root}
      data-testid={`learning-card-${card.id}`}
      sx={{ height: '100%', bgcolor: 'common.black', overflow: 'hidden', containerType: 'size', display: 'grid', justifyItems: 'center' }}
    >
      <Box ref={stage} data-testid={`learning-stage-${card.id}`} sx={stageSx(player.portrait)}>
        <LearningStage card={card} player={player} preload={preload} />
        <Box aria-hidden sx={(theme) => ({ position: 'absolute', inset: 0, background: scrim(theme), pointerEvents: 'none' })} />
        {/* The overlay lets a tap through to the video; only its own controls take one. */}
        <Stack
          spacing={0.5}
          sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, px: 2, pb: 1, color: 'common.white', pointerEvents: 'none', '& button, & a, & [role="slider"], & .MuiSlider-root': { pointerEvents: 'auto' } }}
        >
          {captions.choice !== 'off' && <LearningSubtitle id={card.id} line={captions.line} />}
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-end' }}>
            <Box sx={{ flex: 1, minWidth: 0, pb: 0.5 }}>
              <LearningCaption card={card} topicLabel={topicLabel} />
            </Box>
            <LearningActionRail
              card={card}
              options={options}
              soundOn={soundOn}
              onToggleSound={onToggleSound}
              onLike={props.onLike}
              onComments={props.onComments}
              onShare={props.onShare}
              onMenuAction={props.onMenuAction}
            />
          </Stack>
          <LearningPlayerControls id={card.id} captions={captions} rate={prefs.rate} onRate={prefs.setRate} fullscreen={fullscreen} />
          <LearningSeekBar id={card.id} position={player.position} duration={duration} buffered={player.buffered} onSeek={player.seek} />
        </Stack>
      </Box>
    </Box>
  );
}
