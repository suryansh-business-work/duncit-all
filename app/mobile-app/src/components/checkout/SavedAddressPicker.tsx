import { useEffect, useRef, useState } from 'react';
import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { handOverPickedAddress } from '@duncit/utils';

import { AddressRadio } from '@/components/checkout/AddressRadio';
import { AddressSheet } from '@/components/checkout/AddressSheet';
import { SummaryNavRow } from '@/components/checkout/SummaryNavRow';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useDeliveryAddress, type UserAddress } from '@/hooks/useDeliveryAddress';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  onPick: (address: UserAddress) => void;
}

/** The saved delivery address the order ships to and that delivery charges are
 * quoted for, with the address book in a sheet. It opens on the address the Pod
 * Shop's "Deliver to" bar picked (else the default), and a pick here becomes the
 * shop's delivery address too (picking re-quotes delivery). Hidden while the
 * book is empty. RN twin of mWeb's SavedAddressPicker. */
export function SavedAddressPicker({ onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { addresses, selected, select } = useDeliveryAddress();
  const [open, setOpen] = useState(false);
  const pickedRef = useRef('');

  // Hand the chosen address to the form once per change.
  useEffect(() => handOverPickedAddress(selected, pickedRef, onPick), [selected, onPick]);

  if (!selected) return null;

  return (
    <SurfaceCard testID="checkout-address-picker" gap={spacing.sm}>
      <Text role="heading" fontSize={17} fontWeight="600" color="$color">
        {t('mweb.checkout.deliverTo')}
      </Text>
      <AddressRadio
        testID="checkout-address-current"
        address={selected}
        checked
        onPress={() => setOpen(true)}
      />
      <SummaryNavRow
        testID="checkout-address-field"
        icon="location-on"
        title={t('mweb.checkout.chooseAddress')}
        onPress={() => setOpen(true)}
      />
      <AddressSheet
        testID="checkout-address"
        open={open}
        onClose={() => setOpen(false)}
        title={t('mweb.checkout.selectAddress')}
        addresses={addresses}
        selectedId={selected.id}
        onSelect={(address) => select(address.id)}
      />
    </SurfaceCard>
  );
}
