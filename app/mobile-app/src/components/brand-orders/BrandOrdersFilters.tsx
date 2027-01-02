import { ScrollView } from 'react-native';
import { XStack, YStack } from 'tamagui';
import { ALL_FULFILMENT_STATUSES, statusLabel } from '@duncit/utils';

import { DeskSearch } from '@/components/brand-studio/DeskSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { ChoiceChip } from './ChoiceChip';

interface Props {
  search: string;
  status: string;
  onSearch: (value: string) => void;
  onStatus: (status: string) => void;
}

/** The order search and the status chips — "All", then every status in the
 * seller's working order. RN twin of mWeb's BrandOrdersFilters. */
export function BrandOrdersFilters({ search, status, onSearch, onStatus }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={12}>
      <DeskSearch
        testID="brand-orders-search"
        value={search}
        onChange={onSearch}
        label={t('mweb.brandOrders.searchLabel')}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        aria-label={t('mweb.brandOrders.statusFilterLabel')}
      >
        <XStack gap={8}>
          <ChoiceChip
            solid
            testID="brand-orders-status-all"
            label={t('mweb.brandOrders.statusAll')}
            active={!status}
            onPress={() => onStatus('')}
          />
          {ALL_FULFILMENT_STATUSES.map((value) => (
            <ChoiceChip
              solid
              key={value}
              testID={`brand-orders-status-${value}`}
              label={statusLabel(value, t)}
              active={status === value}
              onPress={() => onStatus(value)}
            />
          ))}
        </XStack>
      </ScrollView>
    </YStack>
  );
}
