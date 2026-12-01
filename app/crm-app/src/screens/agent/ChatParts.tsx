import { Spinner, Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';

interface SuggestionsProps {
  title: string;
  suggestions: readonly string[];
  onPick: (text: string) => void;
  testID: string;
}

/** Questions to start from, or to ask next: a press sends one. */
export function ChatSuggestions({
  title,
  suggestions,
  onPick,
  testID,
}: Readonly<SuggestionsProps>) {
  if (suggestions.length === 0) return null;
  return (
    <YStack gap="$2" testID={testID}>
      <Text color="$muted" fontSize="$2">
        {title}
      </Text>
      {suggestions.map((suggestion, index) => (
        <YStack
          key={suggestion}
          {...SURFACE}
          role="button"
          onPress={() => onPick(suggestion)}
          minHeight={MOBILE.touch}
          justifyContent="center"
          pressStyle={{ backgroundColor: '$hover' }}
          testID={`${testID}-${index}`}
        >
          <Text>{suggestion}</Text>
        </YStack>
      ))}
    </YStack>
  );
}

/** The answer is on its way. */
export function ChatThinking({ label }: Readonly<{ label: string }>) {
  return (
    <XStack gap="$2" alignItems="center" role="status" aria-live="polite" testID="chat-thinking">
      <Spinner size="small" color="$accentText" />
      <Text color="$muted">{label}</Text>
    </XStack>
  );
}

/** The row over a chat: what it is, and Start over once something was said. */
export function ChatHeading({
  text,
  restartLabel,
  canRestart,
  onRestart,
}: Readonly<{ text: string; restartLabel: string; canRestart: boolean; onRestart: () => void }>) {
  return (
    <XStack alignItems="center" gap="$2">
      <Text flex={1} color="$muted">
        {text}
      </Text>
      {canRestart ? (
        <DuncitButton
          label={restartLabel}
          onPress={onRestart}
          variant="ghost"
          size="sm"
          testID="chat-restart"
        />
      ) : null}
    </XStack>
  );
}
