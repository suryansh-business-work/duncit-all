import { Theme, XStack, YStack } from 'tamagui';
import type { TutorialOptionFlags } from '@duncit/utils';

import type { TutorialItem } from '@/hooks/useTutorialFeed';
import { useTutorialPlayer } from '@/hooks/useTutorialPlayer';
import { TutorialActionRail } from './TutorialActionRail';
import { TutorialCaption } from './TutorialCaption';
import { TutorialSeekBar } from './TutorialSeekBar';
import { TutorialVideo } from './TutorialVideo';

interface Props {
  item: TutorialItem;
  options: TutorialOptionFlags;
  topicLabel: string;
  width: number;
  height: number;
  isActive: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
  onLike: () => void;
  onComment: () => void;
  onShare: () => void;
  onMore: () => void;
  onStarted: () => void;
  onWatched: () => void;
}

/** One full-screen tutorial: the whole video, its caption, the seek bar and the actions. Always
 * drawn on the dark theme so the overlay stays legible over any frame. mWeb twin: LearningReelCard. */
export function TutorialReel({
  item,
  options,
  topicLabel,
  width,
  height,
  isActive,
  soundOn,
  onToggleSound,
  onLike,
  onComment,
  onShare,
  onMore,
  onStarted,
  onWatched,
}: Readonly<Props>) {
  const player = useTutorialPlayer({
    url: item.video_url,
    isActive,
    muted: !soundOn,
    onStarted,
    onWatched,
  });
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
          <TutorialSeekBar
            id={item.id}
            position={player.position}
            duration={player.duration || item.duration_sec}
            onSeek={player.seek}
          />
        </YStack>
      </YStack>
    </Theme>
  );
}
