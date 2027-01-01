import { useCallback, useRef } from 'react';
import { Box, Stack } from '@mui/material';
import {
  hasStartedTutorial,
  hasWatchedEnough,
  nextTutorialAudio,
  tutorialAudio,
  videoSourceUrl,
  type TutorialMenuAction,
  type TutorialOptionFlags,
} from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { glass } from './glass';
import LearningActionRail from './LearningActionRail';
import LearningBackdrop from './LearningBackdrop';
import LearningCaption from './LearningCaption';
import LearningPlayerControls from './LearningPlayerControls';
import LearningSeekBar from './LearningSeekBar';
import LearningSoundPill from './LearningSoundPill';
import LearningStage from './LearningStage';
import LearningSubtitle from './LearningSubtitle';
import { useLearningCaptions } from './useLearningCaptions';
import { useLearningFullscreen } from './useLearningFullscreen';
import { useLearningKeys } from './useLearningKeys';
import { useLearningPlayer } from './useLearningPlayer';
import type { LearningPlayerPrefs } from './useLearningPlayerPrefs';
import type { LearningSound } from './useLearningSound';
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
  sound: LearningSound;
  /** The feed's language filter ('' for all): what it is heard in until the member picks. */
  language: string;
  /** Subtitles, language, speed and text size, shared by the whole reel. */
  prefs: LearningPlayerPrefs;
}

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

/** One full-height Learnings reel, from the bottom up: the controls and seek bar on a dark dock, the
 * subtitle right above them, then the text and the actions. Native twin: TutorialReel. */
export default function LearningReelCard(props: Readonly<Props>) {
  const { card, topicLabel, options, active, preload, sound, language, prefs, onStarted, onWatched } = props;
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
  const { locale } = useTranslation();
  const audio = tutorialAudio(card, [prefs.audio, language, locale]);
  const src = preload ? videoSourceUrl(audio.video_url) : undefined;
  const player = useLearningPlayer({ src, active, muted: !sound.on, rate: prefs.rate, onSoundBlocked: sound.block, onProgress, onEnded });
  const duration = player.duration || card.duration_sec;
  const captions = useLearningCaptions({ id: card.id, active, position: player.position, preferred: prefs.captions, onChoose: prefs.setCaptions });
  const fullscreen = useLearningFullscreen(stage, player.ref);
  // The subtitles follow the voice, unless they are off or not made in that language.
  const nextAudio = () => {
    const next = nextTutorialAudio(audio);
    prefs.setAudio(next);
    if (captions.choice !== 'off' && captions.available.includes(next)) prefs.setCaptions(next);
  };
  useLearningKeys(root, {
    active,
    position: player.position,
    duration,
    rate: prefs.rate,
    toggle: player.toggle,
    seek: player.seek,
    onRate: prefs.setRate,
    onToggleSound: sound.toggle,
    onCycleCaptions: captions.cycle,
    onFullscreen: fullscreen.toggle,
  });

  return (
    <Box
      ref={root}
      data-testid={`learning-card-${card.id}`}
      sx={{ position: 'relative', height: '100%', bgcolor: 'common.black', overflow: 'hidden', containerType: 'size', display: 'grid', justifyItems: 'center' }}
    >
      {preload && card.thumbnail_url ? <LearningBackdrop src={card.thumbnail_url} /> : null}
      <Box ref={stage} data-testid={`learning-stage-${card.id}`} sx={stageSx(player.portrait)}>
        <LearningStage card={card} src={src} player={player} soundBlocked={sound.blocked} onUnblockSound={sound.unblock} />
        {sound.blocked && active && <LearningSoundPill />}
        {/* The overlay lets a tap through to the video; only its own controls take one. */}
        <Stack
          spacing={1}
          sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, color: 'common.white', pointerEvents: 'none', '& button, & a, & [role="slider"], & .MuiSlider-root': { pointerEvents: 'auto' } }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-end', px: 1.5 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <LearningCaption card={card} topicLabel={topicLabel} open={prefs.textOpen} onOpenChange={prefs.setTextOpen} />
            </Box>
            <LearningActionRail
              card={card}
              options={options}
              soundOn={sound.on}
              onToggleSound={sound.toggle}
              onLike={props.onLike}
              onComments={props.onComments}
              onShare={props.onShare}
              onMenuAction={props.onMenuAction}
            />
          </Stack>
          {captions.choice !== 'off' && <LearningSubtitle id={card.id} line={captions.line} />}
          <Box sx={(theme) => ({ ...glass(theme), px: 1.5, py: 0.5 })}>
            <LearningPlayerControls id={card.id} audio={audio} onNextAudio={nextAudio} captions={captions} rate={prefs.rate} onRate={prefs.setRate} fullscreen={fullscreen} />
            <LearningSeekBar id={card.id} position={player.position} duration={duration} buffered={player.buffered} onSeek={player.seek} />
          </Box>
        </Stack>
      </Box>
    </Box>
  );
}
