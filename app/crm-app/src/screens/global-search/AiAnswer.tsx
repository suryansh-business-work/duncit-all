import { Text, XStack, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { ToneChip } from '@/components/ToneChip';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  summary: string | null;
  interpreted: readonly string[];
}

/** What the AI understood (the words it searched for) and its short answer, above the results. */
export function AiAnswer({ summary, interpreted }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!summary && interpreted.length === 0) return null;
  return (
    <YStack gap="$2" testID="search-ai-answer">
      {summary ? (
        <Card testID="search-ai-summary">
          <Text>{summary}</Text>
        </Card>
      ) : null}
      {interpreted.length > 0 ? (
        <XStack flexWrap="wrap" gap="$2" alignItems="center">
          <Text color="$muted" fontSize="$2">
            {t('shell.globalSearch.aiSearchedFor')}
          </Text>
          {interpreted.map((term) => (
            <ToneChip key={term} label={term} tone="default" />
          ))}
        </XStack>
      ) : null}
    </YStack>
  );
}
