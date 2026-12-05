import { Text, XStack, YStack } from 'tamagui';
import {
  ASK_DUNCIT_ARG_VALUE_KEYS,
  askDuncitActionRows,
  type AskDuncitArgValue,
} from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

/**
 * "What will change" on an approval card, as label and value rows (twin of
 * mWeb's ActionChanges). A preview that is not readable JSON is shown as it
 * came, so nothing the person approves is ever hidden from them.
 */
export function AskActionChanges({ preview }: Readonly<{ preview: string }>) {
  const { t } = useTranslation();
  const rows = askDuncitActionRows(preview);
  const shown = (value: AskDuncitArgValue) =>
    value.kind === 'text' ? value.text : t(ASK_DUNCIT_ARG_VALUE_KEYS[value.kind]);
  if (rows === null) {
    return (
      <Text
        fontSize={12}
        color="$color"
        backgroundColor="$soft"
        padding={8}
        borderRadius={8}
        numberOfLines={8}
      >
        {preview}
      </Text>
    );
  }
  if (!rows.length) return null;
  return (
    <YStack
      testID="ask-duncit-action-changes"
      backgroundColor="$soft"
      padding={8}
      borderRadius={8}
      gap={4}
    >
      <Text
        fontSize={11}
        fontWeight="700"
        color="$muted"
        textTransform="uppercase"
        letterSpacing={0.5}
      >
        {t('askDuncit.action.changes')}
      </Text>
      {rows.map((row) => (
        <XStack key={row.key} gap={12} alignItems="flex-start">
          <Text fontSize={13} color="$muted" flexShrink={0} maxWidth="45%">
            {row.label}
          </Text>
          <Text fontSize={13} fontWeight="600" color="$color" flex={1}>
            {shown(row.value)}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}
