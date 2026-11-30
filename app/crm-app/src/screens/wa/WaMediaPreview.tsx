import { Image } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Text, XStack, useTheme } from 'tamagui';

import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

const HEIGHT = 180;

interface Props {
  kind: string;
  /** A public link, or a data URI of a file the gateway held. */
  src: string;
  name: string;
  alt: string;
}

function AudioPreview({ src, name }: Readonly<Pick<Props, 'src' | 'name'>>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const player = useAudioPlayer({ uri: src });
  const { playing } = useAudioPlayerStatus(player);
  const label = playing ? t('crmApp.wa.pauseAudio') : t('crmApp.wa.playAudio');
  return (
    <XStack
      role="button"
      aria-label={label}
      onPress={() => (playing ? player.pause() : player.play())}
      alignItems="center"
      gap="$2"
      minHeight={MOBILE.touch}
      testID="wa-audio"
    >
      <MaterialIcons
        name={playing ? 'pause-circle' : 'play-circle'}
        size={30}
        color={theme.accentText?.val}
      />
      <Text flex={1} numberOfLines={1}>
        {name}
      </Text>
    </XStack>
  );
}

function VideoPreview({ src, alt }: Readonly<Pick<Props, 'src' | 'alt'>>) {
  const player = useVideoPlayer(src);
  return (
    <VideoView
      player={player}
      style={{ width: '100%', height: HEIGHT, borderRadius: RADII.sm }}
      accessibilityLabel={alt}
    />
  );
}

/** A message's file as it looks: the picture, a player, or the document's name. */
export function WaMediaPreview({ kind, src, name, alt }: Readonly<Props>) {
  const theme = useTheme();
  if (kind === 'IMAGE')
    return (
      <Image
        source={{ uri: src }}
        style={{ width: '100%', height: HEIGHT, borderRadius: RADII.sm }}
        resizeMode="contain"
        accessibilityLabel={alt}
        testID="wa-image"
      />
    );
  if (kind === 'VIDEO') return <VideoPreview src={src} alt={alt} />;
  if (kind === 'AUDIO') return <AudioPreview src={src} name={name} />;
  return (
    <XStack alignItems="center" gap="$2" testID="wa-document">
      <MaterialIcons name="description" size={MOBILE.icon} color={theme.muted?.val} />
      <Text flex={1} numberOfLines={2}>
        {name}
      </Text>
    </XStack>
  );
}
