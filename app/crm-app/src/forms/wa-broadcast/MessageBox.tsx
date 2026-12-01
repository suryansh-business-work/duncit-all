import { useId, useMemo, useRef } from 'react';
import { useController, type Control } from 'react-hook-form';
import { Label, Text, TextArea, YStack } from 'tamagui';

import type { WaBroadcastValues } from './wa-broadcast.types';

interface Selection {
  start: number;
  end: number;
}

/** Where the cursor is in the message, or what of it is selected. */
export function useMessageCursor() {
  const selection = useRef<Selection | null>(null);
  return useMemo(
    () => ({
      moved: (next: Selection) => {
        selection.current = next;
      },
      /** The text was replaced as a whole: the next placeholder goes to its end. */
      forget: () => {
        selection.current = null;
      },
      /** The text with a placeholder at the cursor, over what is selected; at the end before the box was touched. */
      insert: (text: string, token: string): string => {
        const { start, end } = selection.current ?? { start: text.length, end: text.length };
        const after = Math.min(start, text.length) + token.length;
        selection.current = { start: after, end: after };
        return `${text.slice(0, start)}${token}${text.slice(end)}`;
      },
    }),
    [],
  );
}

export type MessageCursor = ReturnType<typeof useMessageCursor>;

interface Props {
  control: Control<WaBroadcastValues>;
  cursor: MessageCursor;
  label: string;
  hint: string;
  testID: string;
}

/** The message of a bulk send, which keeps track of its cursor for the placeholders. */
export function MessageBox({ control, cursor, label, hint, testID }: Readonly<Props>) {
  const id = useId();
  const { field, fieldState } = useController({ control, name: 'text' });
  const error = fieldState.error?.message;
  return (
    <YStack gap="$1">
      <Label htmlFor={id} fontWeight="600">
        {label}
      </Label>
      <TextArea
        id={id}
        value={field.value}
        onChangeText={field.onChange}
        onBlur={field.onBlur}
        onSelectionChange={({ nativeEvent }) => cursor.moved(nativeEvent.selection)}
        aria-label={label}
        aria-invalid={Boolean(error)}
        minHeight={110}
        borderColor={error ? '$danger' : '$inputBorder'}
        testID={testID}
      />
      {error ? (
        <Text color="$danger" fontSize="$2" role="alert" testID={`${testID}-error`}>
          {error}
        </Text>
      ) : (
        <Text color="$muted" fontSize="$2">
          {hint}
        </Text>
      )}
    </YStack>
  );
}
