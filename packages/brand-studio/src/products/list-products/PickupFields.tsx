import type { ReactNode } from 'react';
import type { Control } from 'react-hook-form';
import { MenuItem, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfTextField } from '@duncit/forms';
import { pickupUnusableReason } from '@duncit/forms/schemas';
import { isWarehouseUsable, type BrandWarehouse } from '../../brand/brand-settings/warehouse.queries';
import type { ProductListingValues } from './list-products.types';

/** In the app layout the label and its guidance are read before the box, as the
 * native Delivery step draws them; the console keeps them on the field. */
function Guided({ id, label, hint, required, children }: Readonly<{ id: string; label: string; hint: string; required?: boolean; children: ReactNode }>) {
  return (
    <Stack spacing={1}>
      <Stack spacing={0.5}>
        <Typography id={id} variant="subtitle2" component="p" sx={{ fontWeight: 700 }}>
          {label}
          {required && <span aria-hidden> *</span>}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {hint}
        </Typography>
      </Stack>
      {children}
    </Stack>
  );
}

interface Props {
  control: Control<ProductListingValues>;
  warehouses: readonly BrandWarehouse[];
  phone?: boolean;
}

/** Where ShipRocket collects the product, and the free-delivery offer. */
export default function PickupFields({ control, warehouses, phone }: Readonly<Props>) {
  const { t } = useTranslation();
  const pickupLabel = t('partners.listProductsPage.shipFromWarehouse');
  const pickupHint = t('partners.listProductsPage.pickupHint');
  const freeLabel = t('partners.listProductsPage.freeDeliveryAbove');
  const freeHint = t('partners.listProductsPage.freeDeliveryHint');
  const options = warehouses.map((warehouse) => (
    <MenuItem key={warehouse.id} value={warehouse.id} disabled={!isWarehouseUsable(warehouse)}>
      {warehouse.nickname} — {warehouse.city}
      {pickupUnusableReason(t, warehouse) && ` (${pickupUnusableReason(t, warehouse)})`}
    </MenuItem>
  ));
  const amount = { min: 0, step: 1, inputMode: 'numeric' } as const;

  if (phone) {
    return (
      <>
        <Guided id="listing-pickup-label" label={pickupLabel} hint={pickupHint} required>
          <RhfTextField control={control} name="pickup_location_id" select required slotProps={{ select: { labelId: 'listing-pickup-label' } }}>
            {options}
          </RhfTextField>
        </Guided>
        <Guided id="listing-free-delivery-label" label={freeLabel} hint={freeHint}>
          <RhfTextField control={control} name="free_delivery_above" type="number" slotProps={{ htmlInput: { ...amount, 'aria-labelledby': 'listing-free-delivery-label' } }} />
        </Guided>
      </>
    );
  }

  return (
    <>
      <RhfTextField control={control} name="pickup_location_id" label={pickupLabel} select required hint={pickupHint}>
        {options}
      </RhfTextField>
      <RhfTextField control={control} name="free_delivery_above" label={freeLabel} type="number" slotProps={{ htmlInput: amount }} hint={freeHint} sx={{ maxWidth: 320 }} />
    </>
  );
}
