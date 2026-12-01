import { useCallback } from 'react';
import { Box, Stack } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import { hasStartedTutorial, hasWatchedEnough, type TutorialMenuAction, type TutorialOptionFlags } from '@duncit/utils';
import LearningActionRail from './LearningActionRail';
import LearningCaption from './LearningCaption';
import LearningSeekBar from './LearningSeekBar';
import LearningStage from './LearningStage';
import { useLearningPlayer } from './useLearningPlayer';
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
  ...(portrait ? { '@container (min-width: 600px)': { width: 'min(100cqw, max(360px, calc(100cqh * 9 / 16)))' } } : {}),
});

/** One full-height Learnings reel: the whole video, its caption, the seek bar and the actions. Native twin: TutorialReel. */
export default function LearningReelCard(props: Readonly<Props>) {
  const { card, topicLabel, options, active, preload, soundOn, onToggleSound, onSoundBlocked, onStarted, onWatched } = props;
  const onProgress = useCallback(
    (position: number, duration: number) => {
      if (hasStartedTutorial(position)) onStarted(card);
      if (hasWatchedEnough(position, duration)) onWatched(card);
    },
    [card, onStarted, onWatched],
  );
  const onEnded = useCallback(() => onWatched(card), [card, onWatched]);
  const player = useLearningPlayer({ active, muted: !soundOn, onSoundBlocked, onProgress, onEnded });

  return (
    <Box
      data-testid={`learning-card-${card.id}`}
      sx={{ height: '100%', bgcolor: 'common.black', overflow: 'hidden', containerType: 'size', display: 'grid', justifyItems: 'center' }}
    >
      <Box sx={stageSx(player.portrait)}>
        <LearningStage card={card} player={player} preload={preload} />
        <Box aria-hidden sx={(theme) => ({ position: 'absolute', inset: 0, background: scrim(theme), pointerEvents: 'none' })} />
        {/* The overlay lets a tap through to the video; only its own controls take one. */}
        <Stack
          spacing={0.5}
          sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, px: 2, pb: 1, color: 'common.white', pointerEvents: 'none', '& button, & a, & [role="slider"], & .MuiSlider-root': { pointerEvents: 'auto' } }}
        >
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
          <LearningSeekBar id={card.id} position={player.position} duration={player.duration || card.duration_sec} onSeek={player.seek} />
        </Stack>
      </Box>
    </Box>
  );
}
