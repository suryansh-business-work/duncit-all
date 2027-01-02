import { useEffect, useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { DEFAULT_HOST_POD_FILTERS, type HostPodFilters } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog/DuncitDialog';
import { FilterChip } from '@/components/leaderboard/LeaderboardFilters';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  open: boolean;
  initial: HostPodFilters;
  onApply: (filters: HostPodFilters) => void;
  onClose: () => void;
}

const TYPES: readonly HostPodFilters['type'][] = ['ALL', 'PHYSICAL', 'VIRTUAL'];
const PRICES: readonly HostPodFilters['price'][] = ['ALL', 'PAID', 'FREE'];

/**
 * Your Pods' filters on top of its tabs (the tab is the time): Physical or
 * Virtual, Paid or Free, sent to the server so the rows and the total are both
 * filtered. The twin of mWeb's HostPodFiltersSheet.
 */
export function HostPodFiltersSheet({ open, initial, onApply, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<HostPodFilters>(initial);
  useEffect(() => {
    if (open) setDraft(initial);
  }, [open, initial]);

  const group = <T extends string>(
    title: string,
    options: readonly T[],
    value: T,
    onPick: (next: T) => void,
    key: string,
    labelOf: (o: T) => string,
  ) => (
    <YStack gap={8} role="radiogroup" aria-label={title}>
      <Text
        fontSize={13}
        fontWeight="600"
        color="$muted"
        textTransform="uppercase"
        letterSpacing={0.6}
      >
        {title}
      </Text>
      <XStack gap={8} flexWrap="wrap">
        {options.map((option) => (
          <FilterChip
            key={option}
            testID={`host-pod-filter-${key}-${option}`}
            label={labelOf(option)}
            selected={option === value}
            onPress={() => onPick(option)}
          />
        ))}
      </XStack>
    </YStack>
  );

  return (
    <DuncitDialog
      open={open}
      onClose={onClose}
      testID="host-pod-filters-sheet"
      title={t('studioMenu.pods.filters')}
      closeLabel={t('studioMenu.infoClose')}
      variant="sheet"
      footer={
        <XStack gap={8}>
          <YStack flex={1}>
            <DuncitButton
              label={t('studioMenu.pods.reset')}
              variant="soft"
              tone="neutral"
              onPress={() => setDraft(DEFAULT_HOST_POD_FILTERS)}
              testID="host-pod-filters-reset"
              fullWidth
            />
          </YStack>
          <YStack flex={1}>
            <DuncitButton
              label={t('studioMenu.pods.apply')}
              onPress={() => onApply(draft)}
              testID="host-pod-filters-apply"
              fullWidth
            />
          </YStack>
        </XStack>
      }
    >
      <YStack gap={16}>
        {group(
          t('studioMenu.pods.filterType'),
          TYPES,
          draft.type,
          (type) => setDraft((d) => ({ ...d, type })),
          'type',
          (o) => t(`studioMenu.pods.type${o}`),
        )}
        {group(
          t('studioMenu.pods.filterPrice'),
          PRICES,
          draft.price,
          (price) => setDraft((d) => ({ ...d, price })),
          'price',
          (o) => t(`studioMenu.pods.price${o}`),
        )}
      </YStack>
    </DuncitDialog>
  );
}
