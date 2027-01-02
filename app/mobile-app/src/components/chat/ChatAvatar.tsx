import { Text, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';

const SIZE = 30;

/** The face closing someone's run of messages: their photo, or their initial. Decorative — the bubble names them. */
export function ChatAvatar({ name, photo }: Readonly<{ name: string; photo?: string | null }>) {
  return (
    <YStack
      testID="chat-avatar"
      width={SIZE}
      height={SIZE}
      borderRadius={SIZE / 2}
      overflow="hidden"
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
      aria-hidden
    >
      {photo ? (
        <AppImage
          source={{ uri: photo }}
          style={{ width: SIZE, height: SIZE }}
          resizeMode="cover"
        />
      ) : (
        <Text fontSize={13} fontWeight="700" color="$color">
          {name.charAt(0).toUpperCase()}
        </Text>
      )}
    </YStack>
  );
}

/** Keeps the bubbles of one run lined up under each other. */
export function ChatAvatarGap() {
  return <YStack width={SIZE} />;
}
