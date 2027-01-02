import { useState } from 'react';
import { Box } from '@mui/material';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { useTranslation } from '../../i18n/useTranslation';
import SummaryNavRow from './SummaryNavRow';
import VenueChargesDialog, { type VenueCharge } from './VenueChargesDialog';

interface Props {
  charges: VenueCharge[];
  currency: string;
  fmt: (value: number) => string;
}

/** Charges paid directly at the venue — shown for transparency, never added to the online total. */
export default function VenueChargesBox({ charges, currency, fmt }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const total = charges.reduce((sum, charge) => sum + Number(charge.amount || 0), 0);
  if (charges.length === 0) return null;
  return (
    <Box data-testid="venue-charges-row">
      <SummaryNavRow
        testId="venue-charges-info"
        icon={<StorefrontIcon />}
        title={t('mweb.checkout.venueCharges')}
        subtitle={`${fmt(total)} · ${t('mweb.checkout.venuePayAtVenue')}`}
        onClick={() => setOpen(true)}
      />
      <VenueChargesDialog open={open} charges={charges} currency={currency} onClose={() => setOpen(false)} />
    </Box>
  );
}
