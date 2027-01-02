import { useMemo } from 'react';
import { Divider, Stack } from '@mui/material';
import BusinessDetailsForm from './business-details-form';
import ShopOrderingForm from './shop-ordering-form';
import { useSaveGstSetup } from './useSaveGstSetup';
import type { GstSetupRow } from './queries';

export default function BusinessTab({ setup }: Readonly<{ setup: GstSetupRow }>) {
  // One save state per form, so a refusal shows under the form that caused it.
  const details = useSaveGstSetup();
  const shop = useSaveGstSetup();
  const values = useMemo(
    () => ({ legal_name: setup.legal_name, gstin: setup.gstin, tan: setup.tan, address: setup.address }),
    [setup]
  );
  const shopValues = useMemo(() => ({ shop_needs_tax_ids: setup.shop_needs_tax_ids }), [setup]);
  return (
    <Stack spacing={3} divider={<Divider />}>
      <BusinessDetailsForm values={values} busy={details.busy} errorMessage={details.errorMessage} onSubmit={details.submit} />
      <ShopOrderingForm
        values={shopValues}
        open={setup.shop_open}
        busy={shop.busy}
        errorMessage={shop.errorMessage}
        onSubmit={shop.submit}
      />
    </Stack>
  );
}
