import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ButtonBase, Skeleton, Typography } from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import { deliveryAreaLine } from '@duncit/utils';
import DeliveryAddressDialog from './DeliveryAddressDialog';
import { useDeliveryAddress } from '../../hooks/useDeliveryAddress';
import { useTranslation } from '../../i18n/useTranslation';

/** The one line under the Pod Shop title: a pin, the place, a chevron. */
const LINE_SX = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 0.25,
  minWidth: 0,
  maxWidth: '100%',
  minHeight: 24,
  textAlign: 'left',
} as const;

/** The Pod Shop ships to an address rather than a city: the line under its
 * title names where, and tapping lists every saved address to switch between
 * (and a way into the address book). Signed out, it leads to the address book,
 * which asks them to sign in first. Native twin:
 * components/shop/DeliveryAddressBar. */
export default function HeaderDeliveryAddress({ signedIn }: Readonly<{ signedIn: boolean }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { addresses, selected, select, loading, error, refetch } = useDeliveryAddress(signedIn);
  const manage = () => {
    setOpen(false);
    navigate('/address-book');
  };
  const line = selected ? deliveryAreaLine(selected) : t('mweb.shop.addDeliveryAddress');

  return (
    <>
      <ButtonBase
        data-testid="header-delivery-address"
        aria-label={`${t('mweb.shop.changeDeliveryAddress')}: ${line}`}
        aria-haspopup="dialog"
        onClick={signedIn ? () => setOpen(true) : manage}
        sx={LINE_SX}
      >
        <LocationOnIcon sx={{ fontSize: 14, color: 'primary.main', flex: '0 0 auto' }} />
        {loading ? (
          <Skeleton variant="text" width={120} height={16} />
        ) : (
          <>
            <Typography noWrap sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary', maxWidth: '55%', mr: 0.5 }}>
              {selected ? `${t('mweb.checkout.deliverTo')} · ${selected.label}` : t('mweb.checkout.deliverTo')}
            </Typography>
            <Typography data-testid="header-delivery-address-line" noWrap sx={{ fontSize: 12, color: 'text.secondary', minWidth: 0 }}>
              {line}
            </Typography>
          </>
        )}
        <KeyboardArrowDownIcon sx={{ fontSize: 16, color: 'text.secondary', flex: '0 0 auto' }} />
      </ButtonBase>
      <DeliveryAddressDialog
        open={open}
        onClose={() => setOpen(false)}
        addresses={addresses}
        selectedId={selected?.id ?? ''}
        loading={loading}
        failed={!!error && addresses.length === 0}
        onRetry={() => refetch()}
        onSelect={(id) => {
          select(id);
          setOpen(false);
        }}
        onManage={manage}
      />
    </>
  );
}
