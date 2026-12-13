import type { RefObject } from 'react';
import { StyleSheet } from 'react-native';
import { VideoView } from 'expo-video';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { useTutorialPlayer } from '@/hooks/useTutorialPlayer';

interface Props {
  id: string;
  title: string;
  thumbnailUrl: string;
  player: ReturnType<typeof useTutorialPlayer>;
  /** For full screen (VideoView.enterFullscreen). */
  viewRef: RefObject<VideoView | null>;
  /** In full screen the system controls take over — the only way out on iOS. */
  fullscreen: boolean;
  onFullscreenExit: () => void;
}

/** The big button in the middle: play while paused, again at the end or after a failure, nothing while it plays. */
function CenterIcon({ player }: Readonly<{ player: Props['player'] }>) {
  const { color } = useThemeColors();
  if (player.failed || player.ended) return <MaterialIcons name="replay" size={48} color={color} />;
  if (player.buffering) return <Spinner size="large" color="$color" />;
  return player.playing ? null : <MaterialIcons name="play-arrow" size={48} color={color} />;
}

/**
 * The picture and the one tap target over it. The whole video is always on
 * screen — never cropped — with its own cover blurred behind whatever the
 * video's shape leaves free. mWeb twin: LearningStage.
 */
export function TutorialVideo({
  id,
  title,
  thumbnailUrl,
  player,
  viewRef,
  fullscreen,
  onFullscreenExit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  let label = player.playing ? t('mweb.tutorials.pause') : t('mweb.tutorials.play');
  if (player.ended) label = t('mweb.tutorials.replay');
  if (player.failed) label = t('mweb.tutorials.retry');
  return (
    <>
      {thumbnailUrl ? (
        <AppImage
          source={{ uri: thumbnailUrl }}
          style={{ ...StyleSheet.absoluteFill, opacity: 0.35 }}
          blurRadius={28}
        />
      ) : null}
      <VideoView
        ref={viewRef}
        testID={`tutorial-video-${id}`}
        accessibilityLabel={t('mweb.tutorials.videoLabel', { vars: { title } })}
        player={player.player}
        style={{ ...StyleSheet.absoluteFill, width: '100%', height: '100%' }}
        contentFit="contain"
        nativeControls={fullscreen}
        onFullscreenExit={onFullscreenExit}
      />
      <YStack
        testID={`tutorial-toggle-${id}`}
        role="button"
        tabIndex={0}
        aria-label={label}
        onPress={player.toggle}
        position="absolute"
        top={0}
        right={0}
        bottom={0}
        left={0}
        alignItems="center"
        justifyContent="center"
      >
        <YStack
          width={76}
          height={76}
          borderRadius={38}
          alignItems="center"
          justifyContent="center"
          backgroundColor={player.playing ? 'transparent' : '$background'}
          opacity={player.playing ? 1 : 0.8}
        >
          <CenterIcon player={player} />
        </YStack>
      </YStack>
      {player.failed ? (
        <YStack
          position="absolute"
          top={16}
          left={16}
          right={16}
          padding={12}
          borderRadius={12}
          backgroundColor="$background"
        >
          <Text role="alert" fontSize={14} color="$color" textAlign="center">
            {t('mweb.tutorials.videoFailed')}
          </Text>
        </YStack>
      ) : null}
    </>
  );
}
