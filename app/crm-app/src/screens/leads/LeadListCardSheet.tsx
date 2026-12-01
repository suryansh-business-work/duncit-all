import { Text, YStack } from 'tamagui';

import { CheckRow } from '@/components/CheckRow';
import { DuncitButton } from '@/components/DuncitButton';
import type { useCardFacts } from '@/features/leads-list/cardFacts';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

interface Props {
  open: boolean;
  cards: ReturnType<typeof useCardFacts>;
  onClose: () => void;
}

/** Leads listing › Show on cards: the portal table's column menu, for the facts on this kind's cards. */
export function LeadListCardSheet({ open, cards, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TabSheet
      open={open}
      title={t('crmApp.leadList.showOnCards')}
      onClose={onClose}
      testID="card-facts"
    >
      <Text color="$muted">{t('crmApp.leadList.showOnCardsHint')}</Text>
      <YStack role="group" aria-label={t('crmApp.leadList.showOnCards')}>
        {cards.options.map((option) => (
          <CheckRow
            key={option.key}
            checked={cards.shown.has(option.key)}
            onChange={(on) => cards.setFact(option.key, on)}
            label={t(option.labelKey)}
            testID={`card-fact-${option.key}`}
          />
        ))}
      </YStack>
      <DuncitButton
        label={t('crmApp.leadList.resetCards')}
        onPress={cards.reset}
        variant="outline"
        fullWidth
        testID="card-facts-reset"
      />
    </TabSheet>
  );
}
