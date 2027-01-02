import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';
import { shipToValues, type ShipToValues } from '@duncit/forms/schemas';
import { brandOrderActions, type ShipmentDocumentKind } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandOrder } from '@/hooks/useBrandOrder';
import { BrandOrderDocuments } from './BrandOrderDocuments';
import { BrandShipToSheet } from './BrandShipToSheet';

interface Props {
  order: BrandOrder;
  busy: boolean;
  onRefresh: () => void;
  onDocument: (kind: ShipmentDocumentKind, mode: 'print' | 'download') => void;
  /** Resolves true once saved, so the sheet closes only on success. */
  onSaveAddress: (values: ShipToValues) => Promise<boolean>;
}

/**
 * The shipment card's actions — only those the shared rule (`brandOrderActions`)
 * says this order allows right now. Booking is the screen's own pinned button.
 * RN twin of mWeb's BrandOrderActions.
 */
export function BrandOrderActions({
  order,
  busy,
  onRefresh,
  onDocument,
  onSaveAddress,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const allowed = brandOrderActions(order);
  const [editing, setEditing] = useState(false);
  const initial = useMemo(() => shipToValues(order.shipping_address), [order.shipping_address]);
  if (!allowed.editAddress && !allowed.documents && !allowed.refreshTracking) return null;
  const icon = (name: 'edit-location' | 'sync') => (
    <MaterialIcons name={name} size={18} color={color} />
  );

  return (
    <YStack gap={8} testID="brand-order-actions">
      {allowed.documents ? <BrandOrderDocuments busy={busy} onDocument={onDocument} /> : null}
      {allowed.editAddress ? (
        <DuncitButton
          label={t('mweb.brandOrders.fixAddress')}
          variant="soft"
          tone="neutral"
          fullWidth
          icon={icon('edit-location')}
          disabled={busy}
          testID="brand-order-fix-address"
          onPress={() => setEditing(true)}
        />
      ) : null}
      {allowed.refreshTracking ? (
        <DuncitButton
          label={t('mweb.brandOrders.refreshTracking')}
          variant="soft"
          tone="neutral"
          fullWidth
          icon={icon('sync')}
          disabled={busy}
          testID="brand-order-refresh"
          onPress={onRefresh}
        />
      ) : null}
      <BrandShipToSheet
        open={editing}
        initial={initial}
        saving={busy}
        onCancel={() => setEditing(false)}
        onSubmit={async (values) => {
          if (await onSaveAddress(values)) setEditing(false);
        }}
      />
    </YStack>
  );
}
