import { listingPauseDialog } from '@duncit/forms/schemas';
import type { Translator } from '@duncit/i18n';
import { brandChangeDialog } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { DeletionRequestRow } from '@/hooks/useBrandDeletionRequests';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

/** The change to a listing that waits for the partner's yes. */
export type PendingProductChange =
  | { kind: 'pause' | 'delete'; product: BrandProduct }
  | { kind: 'withdraw'; product: BrandProduct; request: DeletionRequestRow };

interface Props {
  pending: PendingProductChange;
  busy: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

/** The words of each confirmation, as the Partner app says them. */
function confirmText(t: Translator['t'], { kind, product }: PendingProductChange) {
  const name = product.product_name;
  if (kind === 'pause')
    return { ...listingPauseDialog(t, product), destructive: product.is_active };
  if (kind === 'withdraw') return brandChangeDialog(t, { kind, brand: {} }, name);
  return {
    title: t('partners.listProductsPage.deleteProductListing'),
    message: t('partners.listProductsPage.deleteListingBody', { vars: { name } }),
    confirmLabel: t('shell.common.delete'),
    destructive: true,
  };
}

/**
 * Asked before a listing is paused or put back, deleted while still in review,
 * or its deletion request withdrawn. Mounted only while a change waits.
 */
export function ProductConfirmDialog({ pending, busy, onConfirm, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const text = confirmText(t, pending);
  return (
    <ConfirmDialog
      open
      title={text.title}
      message={text.message}
      confirmLabel={text.confirmLabel}
      destructive={text.destructive}
      busy={busy}
      testID={`product-${pending.kind}-confirm`}
      onConfirm={() => fireAndForget(onConfirm().finally(onClose))}
      onCancel={onClose}
    />
  );
}
