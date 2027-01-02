import { useRef, useState } from 'react';
import type { VideoView } from 'expo-video';
import { Theme, XStack, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import { nextTutorialAudio, tutorialAudio, type TutorialOptionFlags } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialItem } from '@/hooks/useTutorialFeed';
import { useTutorialCaptions } from '@/hooks/useTutorialCaptions';
import { useTutorialPlayer } from '@/hooks/useTutorialPlayer';
import type { TutorialPlayerPrefs } from '@/hooks/useTutorialPlayerPrefs';
import { TutorialActionRail } from './TutorialActionRail';
import { TutorialBackdrop } from './TutorialBackdrop';
import { TutorialCaption } from './TutorialCaption';
import { TutorialGlass } from './TutorialGlass';
import { TutorialPlayerControls } from './TutorialPlayerControls';
import { TutorialSeekBar } from './TutorialSeekBar';
import { TutorialSubtitle } from './TutorialSubtitle';
import { TutorialVideo } from './TutorialVideo';

interface Props {
  item: TutorialItem;
  options: TutorialOptionFlags;
  topicLabel: string;
  width: number;
  height: number;
  isActive: boolean;
  soundOn: boolean;
  /** The feed's language filter ('' for all): what it is heard in until the member picks. */
  language: string;
  /** Subtitles, language, speed and text size, shared by the whole feed. */
  prefs: TutorialPlayerPrefs;
  onToggleSound: () => void;
  onLike: () => void;
  onComment: () => void;
  onShare: () => void;
  onMore: () => void;
  onStarted: () => void;
  onWatched: () => void;
}

/** Most Learnings are recorded 9:16; the picture's box has that shape, up to the card's height. */
const VIDEO_RATIO = 16 / 9;

/** One full-screen tutorial, from the bottom up: the controls and seek bar on a dark dock, the subtitle right
 * above them, then the text and the actions. Always drawn on the dark theme so it stays legible over any
 * frame. mWeb twin: LearningReelCard. */
export function TutorialReel({
  item,
  options,
  topicLabel,
  width,
  height,
  isActive,
  soundOn,
  language,
  prefs,
  onToggleSound,
  onLike,
  onComment,
  onShare,
  onMore,
  onStarted,
  onWatched,
}: Readonly<Props>) {
  const view = useRef<VideoView>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const { locale } = useTranslation();
  const audio = tutorialAudio(item, [prefs.audio, language, locale]);
  const player = useTutorialPlayer({
    url: audio.video_url,
    isActive,
    muted: !soundOn,
    rate: prefs.rate,
    onStarted,
    onWatched,
  });
  const captions = useTutorialCaptions({
    id: item.id,
    isActive,
    position: player.position,
    preferred: prefs.captions,
    onChoose: prefs.setCaptions,
  });
  // The subtitles follow the voice, unless they are off or not made in that language.
  const nextAudio = () => {
    const next = nextTutorialAudio(audio);
    prefs.setAudio(next);
    if (captions.choice !== 'off' && captions.available.includes(next)) prefs.setCaptions(next);
  };
  const enterFullscreen = () => {
    setFullscreen(true);
    view.current?.enterFullscreen().catch((error: unknown) => {
      setFullscreen(false);
      logs.mobileApp.warn('tutorials', 'fullscreen', { error });
    });
  };
  return (
    <Theme name="dark">
      <YStack
        width={width}
        height={height}
        backgroundColor="$background"
        overflow="hidden"
        testID={`tutorial-reel-${item.id}`}
      >
        {item.thumbnail_url ? <TutorialBackdrop uri={item.thumbnail_url} /> : null}
        <TutorialVideo
          id={item.id}
          title={item.title}
          width={width}
          height={Math.min(height, width * VIDEO_RATIO)}
          player={player}
          viewRef={view}
          fullscreen={fullscreen}
          onFullscreenExit={() => setFullscreen(false)}
        />
        {/* The overlay lets a tap through to the video; only its own controls take one. */}
        <YStack position="absolute" left={0} right={0} bottom={0} gap={8} pointerEvents="box-none">
          <XStack gap={12} alignItems="flex-end" paddingHorizontal={12} pointerEvents="box-none">
            <TutorialCaption
              item={item}
              topicLabel={topicLabel}
              open={prefs.textOpen}
              onOpenChange={prefs.setTextOpen}
            />
            <TutorialActionRail
              item={item}
              options={options}
              soundOn={soundOn}
              onLike={onLike}
              onComment={onComment}
              onShare={onShare}
              onToggleSound={onToggleSound}
              onMore={onMore}
            />
          </XStack>
          {captions.choice === 'off' ? null : (
            <TutorialSubtitle id={item.id} line={captions.line} />
          )}
          <YStack paddingHorizontal={12} paddingVertical={8} gap={4}>
            <TutorialGlass radius={0} />
            <TutorialPlayerControls
              id={item.id}
              audio={audio}
              onNextAudio={nextAudio}
              captions={captions}
              rate={prefs.rate}
              onRate={prefs.setRate}
              onFullscreen={enterFullscreen}
            />
            <TutorialSeekBar
              id={item.id}
              position={player.position}
              duration={player.duration || item.duration_sec}
              buffered={player.buffered}
              onSeek={player.seek}
            />
          </YStack>
        </YStack>
      </YStack>
    </Theme>
  );
}
