import { useEffect, useRef, useState } from 'react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import LocationOnRoundedIcon from '@mui/icons-material/LocationOnRounded';
import { handOverPickedAddress } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDeliveryAddress } from '../../hooks/useDeliveryAddress';
import type { UserAddress } from '../account-page/address-book-form';
import AddressOption from './AddressOption';
import CheckoutSheet from './CheckoutSheet';
import SummaryNavRow from './SummaryNavRow';

interface Props {
  onPick: (address: UserAddress) => void;
}

/** The saved delivery address the order ships to and that delivery charges are
 * quoted for, with the address book in a sheet. It opens on the address the Pod
 * Shop header's "Deliver to" pill picked (else the default), and a pick here
 * becomes the shop's delivery address too (picking re-quotes delivery). Hidden
 * while the book is empty. Native twin: components/checkout/SavedAddressPicker. */
export default function SavedAddressPicker({ onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { addresses, selected, select } = useDeliveryAddress();
  const [open, setOpen] = useState(false);
  const pickedRef = useRef('');

  // Hand the chosen address to the form once per change, so the checkout opens
  // pre-filled and delivery is quoted for it immediately.
  useEffect(() => handOverPickedAddress(selected, pickedRef, onPick), [selected, onPick]);

  if (!selected) return null;
  return (
    <Card data-testid="checkout-address-picker">
      <CardContent sx={{ p: 2 }}>
        <Typography component="h2" sx={{ fontSize: '1.0625rem', fontWeight: 600, mb: 1 }}>
          {t('mweb.checkout.deliverTo')}
        </Typography>
        <Box data-testid="checkout-address-selected">
          <AddressOption address={selected} checked onSelect={() => setOpen(true)} testId="checkout-address-current" />
        </Box>
        <SummaryNavRow
          testId="checkout-address-field"
          icon={<LocationOnRoundedIcon />}
          title={t('mweb.checkout.chooseAddress')}
          onClick={() => setOpen(true)}
        />
        <CheckoutSheet id="address" open={open} title={t('mweb.checkout.selectAddress')} onClose={() => setOpen(false)}>
          <Stack spacing={1}>
            {addresses.map((address) => (
              <AddressOption
                key={address.id}
                testId={`checkout-address-option-${address.id}`}
                address={address}
                checked={address.id === selected.id}
                onSelect={() => {
                  select(address.id);
                  setOpen(false);
                }}
              />
            ))}
          </Stack>
        </CheckoutSheet>
      </CardContent>
    </Card>
  );
}
