import { useMemo, useState } from 'react';
import { Box, Chip, Divider, Stack, Typography } from '@mui/material';
import ProductDetailDialog, { type VariantPick } from '../ProductDetailDialog';
import SectionHeader from '../../../components/SectionHeader';
import { CAPPED_PANEL_SX } from '../../../components/scroll-panel/scrollPanelSx';
import { SURFACE_SX } from '../../../theme';
import { useTranslation } from '../../../i18n/useTranslation';
import PodShopRow from './PodShopRow';
import { canOrderProduct } from '@duncit/utils';
import { useShopOrdering } from '../../../hooks/useShopOrdering';

interface Props {
  pod: any;
  priceFormat: (amount: number) => string;
  selectedProducts: Record<string, number>;
  onSelectionChange: (next: Record<string, number>) => void;
  /** Variant-aware total for this pod's selection (base + variant lines). */
  selectedTotal?: number;
  /** A variant line change from the detail dialog (row + picked variant + qty). */
  onVariantQuantity?: (row: any, variant: VariantPick, quantity: number) => void;
  /** Inside the Pod Shop | Pod Rent switch: no frame or header of its own. */
  embedded?: boolean;
  /** Show only the first rows (the Pod Details card); the See all sheet shows every one. */
  limit?: number;
  /** The pod is over: a read-only "What was on offer" — names and prices, no stock, cart or total. */
  isExpired?: boolean;
}

/** Footer label: a count of selected products, or a neutral total caption. */
function productCountLabel(count: number): string {
  if (count === 0) return 'Selected product total';
  return `${count} product${count === 1 ? '' : 's'} selected`;
}

/** Under the products: a closed note, else the running total of what is selected. */
function ShopFooter({ closed, label, total }: Readonly<{ closed: boolean; label: string; total: string }>) {
  const { t } = useTranslation();
  if (closed) {
    return (
      <Typography variant="caption" data-testid="pod-shop-closed-note" sx={{ color: 'text.secondary' }}>
        {t('mweb.podDetails.shopClosed')}
      </Typography>
    );
  }
  return (
    <Stack direction="row" data-testid="pod-shop-total" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        {total}
      </Typography>
    </Stack>
  );
}

/** The pod's own shop: its products as rows on one card, with a running total.
 * On its own card the rows scroll inside a capped height, so a big shop never
 * stretches Pod Details (embedded, the Pod Shop | Pod Rent card caps it).
 * Native twin: details/PodShop. */
export default function PodCommercePreview({ pod, priceFormat, selectedProducts, onSelectionChange, selectedTotal, onVariantQuantity, embedded = false, limit, isExpired = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const requests = (pod.product_requests ?? []).filter((item: any) => item?.product_name);
  // Add-to-cart works until the pod is over, unless its owner closed the shop.
  const closed = pod.products_enabled === false;
  const readOnly = closed || isExpired;
  // View only until ordering opens; the server refuses it at checkout too.
  const ordering = useShopOrdering();
  const comingSoon = !readOnly && !ordering.open;
  let statusLabel = pod.products_enabled ? 'Available' : 'Closed';
  if (comingSoon) statusLabel = t('mweb.shop.comingSoon');
  const [infoProductId, setInfoProductId] = useState<string | null>(null);

  const baseTotal = useMemo(
    () => requests.reduce((sum: number, item: any) => sum + (selectedProducts[item.product_id] || 0) * Number(item.unit_cost || 0), 0),
    [requests, selectedProducts]
  );
  // The variant-aware total from the cart wins when provided.
  const shownTotal = selectedTotal ?? baseTotal;
  const selectedCount = Object.values(selectedProducts).filter((quantity) => quantity > 0).length;
  const mutedColor = 'text.secondary';
  const updateQuantity = (productId: string, quantity: number) => {
    const next = { ...selectedProducts };
    if (quantity <= 0) delete next[productId];
    else next[productId] = quantity;
    onSelectionChange(next);
  };

  const infoProduct = requests.find((item: any) => item.product_id === infoProductId);
  const infoMax = Number(infoProduct?.available_count ?? infoProduct?.quantity ?? 0);
  const updateInfoLine = (quantity: number, variant: VariantPick | null) => {
    if (!infoProductId) return;
    if (variant && onVariantQuantity && infoProduct) {
      onVariantQuantity(infoProduct, variant, quantity);
      return;
    }
    updateQuantity(infoProductId, quantity);
  };

  return (
    <Box data-testid="pod-shop" sx={embedded ? undefined : { ...SURFACE_SX, p: 2, overflow: 'hidden' }}>
      {!embedded && (
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Box sx={{ minWidth: 0 }}>
          <SectionHeader testId="pod-shop-header" title={t(isExpired ? 'mweb.podDetails.whatWasOnOffer' : 'mweb.shop.title')} />
        </Box>
        {!isExpired && (
          <Chip
            size="small"
            data-testid="pod-shop-status"
            label={statusLabel}
            sx={{ bgcolor: 'action.hover', color: 'text.primary' }}
          />
        )}
      </Stack>
      )}

      {requests.length === 0 ? (
        <Stack
          direction="row"
          spacing={1}
          data-testid="pod-shop-empty"
          sx={{
            alignItems: "center",
            mt: 2
          }}>
          <Typography variant="body2" sx={{ color: mutedColor }}>
            No products available yet.
          </Typography>
        </Stack>
      ) : (
        <Stack spacing={0.9} data-testid="pod-shop-rows" sx={embedded ? undefined : { ...CAPPED_PANEL_SX, mt: 2 }}>
          {(limit ? requests.slice(0, limit) : requests).map((item: any) => (
            <PodShopRow
              key={`${item.product_id}-${item.product_name}`}
              item={item}
              quantity={selectedProducts[item.product_id] || 0}
              readOnly={readOnly}
              isExpired={isExpired}
              comingSoon={!canOrderProduct(ordering, item.product_id)}
              priceFormat={priceFormat}
              onQuantity={updateQuantity}
              onInfo={setInfoProductId}
            />
          ))}
        </Stack>
      )}

      {!isExpired && (
        <>
          <Divider sx={{ my: 1.5 }} />
          {comingSoon && (
            <Typography variant="caption" data-testid="pod-shop-soon-note" sx={{ display: 'block', mb: 1, color: 'text.secondary' }}>
              {t('mweb.shop.comingSoonNote')}
            </Typography>
          )}
          <ShopFooter closed={closed} label={productCountLabel(selectedCount)} total={priceFormat(shownTotal)} />
        </>
      )}

      <ProductDetailDialog
        productId={infoProductId}
        onClose={() => setInfoProductId(null)}
        selection={selectedProducts}
        maxQuantity={infoMax}
        viewOnly={readOnly || (!!infoProductId && !canOrderProduct(ordering, infoProductId))}
        onUpdateLine={updateInfoLine}
      />
    </Box>
  );
}
