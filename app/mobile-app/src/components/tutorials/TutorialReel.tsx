import { useRef, useState } from 'react';
import type { VideoView } from 'expo-video';
import { Theme, XStack, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import type { TutorialOptionFlags } from '@duncit/utils';

import type { TutorialItem } from '@/hooks/useTutorialFeed';
import { useTutorialCaptions } from '@/hooks/useTutorialCaptions';
import { useTutorialPlayer } from '@/hooks/useTutorialPlayer';
import type { TutorialPlayerPrefs } from '@/hooks/useTutorialPlayerPrefs';
import { TutorialActionRail } from './TutorialActionRail';
import { TutorialCaption } from './TutorialCaption';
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
  /** Subtitles and speed, shared by the whole feed. */
  prefs: TutorialPlayerPrefs;
  onToggleSound: () => void;
  onLike: () => void;
  onComment: () => void;
  onShare: () => void;
  onMore: () => void;
  onStarted: () => void;
  onWatched: () => void;
}

/** One full-screen tutorial: the whole video, its subtitles, caption, controls, seek bar and actions. Always
 * drawn on the dark theme so the overlay stays legible over any frame. mWeb twin: LearningReelCard. */
export function TutorialReel({
  item,
  options,
  topicLabel,
  width,
  height,
  isActive,
  soundOn,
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
  const player = useTutorialPlayer({
    url: item.video_url,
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
        <TutorialVideo
          id={item.id}
          title={item.title}
          thumbnailUrl={item.thumbnail_url}
          player={player}
          viewRef={view}
          fullscreen={fullscreen}
          onFullscreenExit={() => setFullscreen(false)}
        />
        {/* The overlay lets a tap through to the video; only its own controls take one. */}
        <YStack
          position="absolute"
          left={0}
          right={0}
          bottom={0}
          padding={16}
          paddingBottom={12}
          gap={4}
          pointerEvents="box-none"
        >
          {captions.choice === 'off' ? null : (
            <TutorialSubtitle id={item.id} line={captions.line} />
          )}
          <XStack gap={12} alignItems="flex-end" pointerEvents="box-none">
            <TutorialCaption item={item} topicLabel={topicLabel} />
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
          <TutorialPlayerControls
            id={item.id}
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
    </Theme>
  );
}
