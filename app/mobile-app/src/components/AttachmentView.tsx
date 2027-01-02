import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { useThemeColors } from '@/hooks/useThemeColors';
import { describeAttachment, typeLabel, type AttachmentInfo } from '@/utils/attachment';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** Video/document card: type icon + file name + type badge + open/download.
 * Tapping opens the file in the device's default viewer. */
function FileCard({ info }: Readonly<{ info: AttachmentInfo }>) {
  const { muted } = useThemeColors();
  const icon = info.kind === 'video' ? 'play-circle-outline' : 'insert-drive-file';
  return (
    <XStack
      testID={`support-attach-${info.url}`}
      role="button"
      aria-label={`Open ${info.name}`}
      tabIndex={0}
      onPress={() => Linking.openURL(info.url)}
      alignItems="center"
      gap={8}
      padding={10}
      maxWidth={240}
      borderRadius={14}
      backgroundColor="$soft"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={22} color={muted} />
      <YStack flex={1} minWidth={0}>
        <Text fontSize={12.5} fontWeight="600" color="$color" numberOfLines={1}>
          {info.name}
        </Text>
        <Text fontSize={11} color="$muted">
          {typeLabel(info.ext)}
        </Text>
      </YStack>
      <MaterialIcons name="file-download" size={18} color={muted} />
    </XStack>
  );
}

interface Props {
  urls: string[];
  /** Thumbnail edge for images (px). */
  size?: number;
}

/** Type-aware attachment list: images render as thumbnails, videos and
 * documents as a tappable file card with the name + type. */
export function AttachmentView({ urls, size = 180 }: Readonly<Props>) {
  if (!urls.length) return null;
  return (
    <YStack gap={8}>
      {urls.map((url) => {
        const info = describeAttachment(url);
        if (info.kind === 'image') {
          return (
            <AppImage
              key={url}
              testID={`support-attach-image-${url}`}
              accessibilityLabel={info.name}
              source={{ uri: url }}
              style={{ width: size, height: size, borderRadius: radii.xs }}
              resizeMode="cover"
            />
          );
        }
        return <FileCard key={url} info={info} />;
      })}
    </YStack>
  );
}
