import { Text } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import type { LineInk } from '@/components/chat/ChatLineMeta';
import { ChatMessageText } from '@/components/chat/ChatMessageText';
import type { ChatMessage } from '@/hooks/useChat';

/** Bubble body: a "deleted" placeholder, or the image and/or text content. */
export function BubbleBody({
  message,
  mine,
  ink,
  imageLabel,
  onOpenProfile,
}: Readonly<{
  message: ChatMessage;
  mine: boolean;
  ink: LineInk;
  imageLabel: string;
  onOpenProfile?: (userId: string) => void;
}>) {
  if (message.deleted) {
    return (
      <Text fontSize={14} fontStyle="italic" color={mine ? '$onPrimary' : '$muted'}>
        deleted
      </Text>
    );
  }
  return (
    <>
      {message.image_url ? (
        <AppImage
          source={{ uri: message.image_url }}
          accessibilityLabel={imageLabel}
          style={{ width: 180, height: 180, borderRadius: radii.xs }}
          resizeMode="cover"
        />
      ) : null}
      {message.text ? (
        <ChatMessageText
          text={message.text}
          ink={ink}
          mentioned={message.mention_users}
          onOpenProfile={onOpenProfile}
        />
      ) : null}
    </>
  );
}
