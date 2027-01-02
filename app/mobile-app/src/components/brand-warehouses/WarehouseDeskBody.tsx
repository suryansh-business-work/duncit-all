import { Spinner, Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { BrandWarehouse } from '@/hooks/useBrandWarehouses';
import { useTranslation } from '@/hooks/useTranslation';
import { WarehouseCard, type WarehouseCardProps } from './WarehouseCard';
import { RiseItem } from '@/animations/RiseItem';

interface Props extends Omit<WarehouseCardProps, 'warehouse'> {
  isLoading: boolean;
  error: string | null;
  /** The brand shown; blank when the partner has none. */
  brandId: string;
  warehouses: BrandWarehouse[];
  onRetry: () => void;
}

/** The pickup addresses of the picked brand: loading, failure with Retry, no brand, none yet, or the cards. */
export function WarehouseDeskBody({
  isLoading,
  error,
  brandId,
  warehouses,
  onRetry,
  ...card
}: Readonly<Props>) {
  const { t } = useTranslation();
  if (isLoading && warehouses.length === 0) {
    return (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        color="$primary"
        testID="brand-warehouses-loading"
      />
    );
  }
  if (error && warehouses.length === 0) {
    return (
      <YStack gap={12} alignItems="flex-start" testID="brand-warehouses-error">
        <Text role="alert" fontSize={13} color="$danger">
          {error}
        </Text>
        <DuncitButton
          label={t('mweb.brandWarehouses.retry')}
          variant="outline"
          size="sm"
          testID="brand-warehouses-retry"
          onPress={onRetry}
        />
      </YStack>
    );
  }
  if (!brandId) {
    return (
      <Text role="status" fontSize={14} color="$muted" testID="brand-warehouses-no-brands">
        {t('mweb.brandWarehouses.noBrands')}
      </Text>
    );
  }
  if (warehouses.length === 0) {
    return (
      <Text role="status" fontSize={14} color="$muted" testID="brand-warehouses-empty">
        {t('partners.warehouses.empty')}
      </Text>
    );
  }
  return (
    <SurfaceCard testID="brand-warehouses-list" padding={0} paddingVertical={4} overflow="hidden">
      {warehouses.map((w, index) => (
        <RiseItem key={w.id} index={index}>
          <YStack borderTopWidth={index === 0 ? 0 : 1} borderColor="$borderColor">
            <WarehouseCard warehouse={w} {...card} />
          </YStack>
        </RiseItem>
      ))}
    </SurfaceCard>
  );
}
