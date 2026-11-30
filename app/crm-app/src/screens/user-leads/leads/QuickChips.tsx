import { ScrollView } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';

import { SelectChip } from '@/components/mobile/SelectChip';
import { QUICK_FILTERS, quickAllowed } from '@/features/wa-leads/leadsView';
import { useLeadsView } from '@/features/wa-leads/viewStore';
import { useTranslation } from '@/hooks/useTranslation';

/** One-tap filters. Each is on or off, and together they narrow the list. */
export function QuickChips() {
  const { t } = useTranslation();
  const quick = useLeadsView((s) => s.quick);
  const allowed = useLeadsView((s) => quickAllowed(s.filter));
  const toggle = useLeadsView((s) => s.toggle);
  return (
    <YStack gap="$1">
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <XStack gap="$2" role="group" aria-label={t('crmWaLeads.quick.label')}>
          {QUICK_FILTERS.map((item) => (
            <SelectChip
              key={item.key}
              label={t(item.labelKey)}
              selected={quick.includes(item.key)}
              disabled={!allowed}
              onPress={() => toggle(item.key)}
              testID={`wa-quick-${item.key}`}
            />
          ))}
        </XStack>
      </ScrollView>
      {allowed ? null : (
        <Text color="$muted" fontSize="$2" testID="wa-quick-off">
          {t('crmWaLeads.quick.off')}
        </Text>
      )}
    </YStack>
  );
}
