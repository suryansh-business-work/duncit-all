import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { MyBrandWarehouseUsageDocument } from '@/graphql/brand-warehouses';
import type { PickupRemoval } from '@/hooks/usePickupActions';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';

type PickupUsage = ResultOf<typeof MyBrandWarehouseUsageDocument>['myBrandPickupLocationUsage'];

interface Props {
  brandId: string;
  target: PickupRemoval;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** Opens a product still shipping from the address, where its pickup address is changed. */
  onOpenProduct: (productId: string) => void;
}

/**
 * Confirms deleting or disabling a pickup address — after showing what still
 * ships from it. An address in use (or the primary one, for disabling) cannot
 * go, so instead of a bare refusal the partner gets the products to move. The
 * server holds the same rule. Mounted only while asked. RN twin of the Partner
 * app's DeleteWarehouseDialog.
 */
export function PickupRemovalDialog({
  brandId,
  target,
  busy,
  onCancel,
  onConfirm,
  onOpenProduct,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [usage, setUsage] = useState<PickupUsage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { warehouse, action } = target;
  const deleting = action === 'delete';
  const name = warehouse.nickname;

  const load = useCallback(async () => {
    const data = await graphqlRequest(
      MyBrandWarehouseUsageDocument,
      { brandId, id: warehouse.id },
      { auth: true },
    );
    setUsage(data.myBrandPickupLocationUsage);
  }, [brandId, warehouse.id]);
  const { isLoading } = useReloadableQuery(load, {
    onError: (err) =>
      setError(`${t('partners.warehouses.usageFailed')} ${toErrorMessage(err, '')}`.trim()),
  });

  let blocker: string | null = null;
  if (usage && !deleting && warehouse.is_default)
    blocker = t('partners.warehouses.primaryBlocked', { vars: { name } });
  else if (usage && usage.count > 0)
    blocker = t('partners.warehouses.inUse', { vars: { count: usage.count, name } });
  const unlisted = usage ? usage.count - usage.products.length : 0;
  const ready = !!usage && !blocker && !isLoading;

  return (
    <DuncitDialog
      open
      onClose={onCancel}
      testID="pickup-removal"
      title={t(
        deleting ? 'partners.ecommBrandPage.deleteWarehouse' : 'partners.warehouses.disableTitle',
      )}
      closeLabel={t('shell.common.close')}
      dismissOnBackdrop={!busy}
    >
      <YStack gap={12}>
        {isLoading ? (
          <XStack role="status" gap={8} alignItems="center">
            <Spinner color="$primary" />
            <Text fontSize={13} color="$muted">
              {t('partners.warehouses.checkingUsage')}
            </Text>
          </XStack>
        ) : null}
        {error && !isLoading ? (
          <Text role="alert" fontSize={13} color="$danger" testID="pickup-removal-error">
            {error}
          </Text>
        ) : null}
        {blocker ? (
          <Text role="alert" fontSize={13} color="$warning" testID="pickup-removal-blocked">
            {blocker}
          </Text>
        ) : null}
        {usage && usage.products.length > 0 ? (
          <YStack
            aria-label={t('partners.warehouses.productsList')}
            testID="pickup-removal-products"
          >
            {usage.products.map((product) => (
              <YStack
                key={product.id}
                role="link"
                aria-label={t('partners.warehouses.openProduct', { vars: { name: product.name } })}
                tabIndex={0}
                paddingVertical={8}
                pressStyle={PRESS_STYLE.row}
                onPress={() => onOpenProduct(product.id)}
                testID={`pickup-removal-product-${product.id}`}
              >
                <Text fontSize={14} color="$primary">
                  {product.name}
                </Text>
                <Text fontSize={12} color="$muted">
                  {product.status}
                </Text>
              </YStack>
            ))}
          </YStack>
        ) : null}
        {unlisted > 0 ? (
          <Text fontSize={12} color="$muted">
            {t('partners.warehouses.inUseMore', { vars: { count: unlisted } })}
          </Text>
        ) : null}
        {ready ? (
          <Text fontSize={14} color="$color" testID="pickup-removal-message">
            {t(
              deleting ? 'partners.warehouses.deleteConfirm' : 'partners.warehouses.disableConfirm',
              { vars: { name } },
            )}
          </Text>
        ) : null}
        <XStack gap={12} justifyContent="flex-end">
          <DuncitButton
            label={t('shell.common.cancel')}
            variant="outline"
            size="sm"
            testID="pickup-removal-cancel"
            onPress={onCancel}
          />
          <DuncitButton
            label={t(deleting ? 'shell.common.delete' : 'partners.warehouses.disable')}
            tone="danger"
            size="sm"
            disabled={busy || !ready}
            loading={busy}
            testID="pickup-removal-confirm"
            onPress={onConfirm}
          />
        </XStack>
      </YStack>
    </DuncitDialog>
  );
}
