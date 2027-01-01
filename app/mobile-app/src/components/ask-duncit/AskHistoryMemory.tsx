import { Text, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import { AskHistoryRow } from './AskHistoryRow';

interface Props {
  facts: readonly { id: string; text: string }[];
  onForget: (id: string) => void;
}

/** The memory tab: what Ask Duncit remembers about the member — the twin of mWeb's HistoryMemory. */
export function AskHistoryMemory({ facts, onForget }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={8}>
      <Text fontSize={14} fontWeight="700" color="$color" role="heading">
        {t('askDuncit.memory.title')}
      </Text>
      {!facts.length && (
        <Text fontSize={13} color="$muted">
          {t('askDuncit.memory.empty')}
        </Text>
      )}
      {facts.map((fact) => (
        <AskHistoryRow
          key={fact.id}
          title={fact.text}
          removeLabel={t('askDuncit.memory.forget')}
          onRemove={() => onForget(fact.id)}
        />
      ))}
    </YStack>
  );
}
