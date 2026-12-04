import { Text } from 'tamagui';

import type { BrandPickupSync } from '@/hooks/useBrandWarehouses';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  syncError: string | null;
  result: BrandPickupSync | null;
}

/** What the last ShipRocket sync said: the request failing, ShipRocket refusing, or done. */
export function SyncOutcomeNote({ syncError, result }: Readonly<Props>) {
  const { t } = useTranslation();
  if (syncError) {
    return (
      <Text role="alert" fontSize={13} color="$danger" testID="brand-warehouses-sync-error">
        {syncError}
      </Text>
    );
  }
  if (result?.shiprocket_error) {
    return (
      <Text role="alert" fontSize={13} color="$danger" testID="brand-warehouses-sync-error">
        {t('mweb.brandWarehouses.syncFailed', { vars: { error: result.shiprocket_error } })}
      </Text>
    );
  }
  if (!result) return null;
  return (
    <Text role="status" fontSize={13} color="$success" testID="brand-warehouses-synced">
      {t('mweb.brandWarehouses.synced')}
      {result.adopted > 0
        ? ` ${t('mweb.brandWarehouses.adopted', { count: result.adopted, vars: { count: result.adopted } })}`
        : ''}
    </Text>
  );
}
