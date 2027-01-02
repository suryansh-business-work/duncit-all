import { useState, type Ref } from 'react';
import { Animated, type TextInput } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Spinner, XStack } from 'tamagui';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface ChatComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  onPickImage: () => void;
  onToggleEmoji: () => void;
  sending: boolean;
  /** The text input, so the @ list can return focus and place the caret. */
  inputRef?: Ref<TextInput>;
  /** The caret moved — the @ list follows it. */
  onCaret?: (position: number) => void;
}

/** Message composer: emoji, text and picture in one pill, with send beside it.
 * RN twin of mWeb's MessageComposer. */
export function ChatComposer({
  value,
  onChangeText,
  onSend,
  onPickImage,
  onToggleEmoji,
  sending,
  inputRef,
  onCaret,
}: Readonly<ChatComposerProps>) {
  const { t } = useTranslation();
  const { muted, onPrimary } = useThemeColors();
  const canSend = value.trim().length > 0;
  const reduce = useReduceMotion();
  const [bounce] = useState(() => new Animated.Value(1));
  const send = () => {
    if (!reduce) {
      bounce.setValue(0.6);
      Animated.spring(bounce, { toValue: 1, friction: 4, useNativeDriver: true }).start();
    }
    onSend();
  };

  return (
    <XStack
      alignItems="flex-end"
      gap={8}
      paddingHorizontal={12}
      paddingVertical={8}
      backgroundColor="$surface"
      borderTopWidth={1}
      borderColor="$borderColor"
    >
      <XStack
        flex={1}
        alignItems="flex-end"
        paddingHorizontal={4}
        borderRadius={24}
        backgroundColor="$soft"
      >
        <XStack
          testID="chat-emoji-toggle"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.chat.emoji')}
          onPress={onToggleEmoji}
          width={44}
          height={44}
          alignItems="center"
          justifyContent="center"
          borderRadius={22}
          pressStyle={PRESS_STYLE.inline}
        >
          <MaterialIcons name="emoji-emotions" size={24} color={muted} />
        </XStack>

        <Input
          testID="chat-input"
          ref={inputRef}
          aria-label={t('mweb.common.message')}
          flex={1}
          value={value}
          onChangeText={onChangeText}
          onSelectionChange={(e) => onCaret?.(e.nativeEvent.selection.start)}
          placeholder={t('mweb.common.typeAMessage')}
          placeholderTextColor="$muted"
          multiline
          maxLength={2000}
          maxHeight={120}
          backgroundColor="transparent"
          borderColor="transparent"
          color="$color"
          paddingHorizontal={4}
          minHeight={44}
        />

        <XStack
          testID="chat-pick-image"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.common.sendImage')}
          aria-disabled={sending}
          onPress={sending ? undefined : onPickImage}
          width={44}
          height={44}
          alignItems="center"
          justifyContent="center"
          borderRadius={22}
          opacity={sending ? 0.5 : 1}
          pressStyle={PRESS_STYLE.control}
        >
          {sending ? (
            <Spinner color="$muted" />
          ) : (
            <MaterialIcons name="image" size={22} color={muted} />
          )}
        </XStack>
      </XStack>

      <XStack
        testID="chat-send"
        role="button"
        tabIndex={0}
        aria-label={t('mweb.common.sendMessage')}
        aria-disabled={!canSend}
        onPress={canSend ? send : undefined}
        width={44}
        height={44}
        alignItems="center"
        justifyContent="center"
        borderRadius={22}
        backgroundColor={canSend ? '$primary' : '$soft'}
        opacity={canSend ? 1 : 0.6}
        pressStyle={PRESS_STYLE.control}
      >
        <Animated.View style={{ transform: [{ scale: bounce }] }}>
          <MaterialIcons name="send" size={20} color={onPrimary} />
        </Animated.View>
      </XStack>
    </XStack>
  );
}
