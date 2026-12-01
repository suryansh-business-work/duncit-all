import { Stack } from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import { useTranslation } from '@duncit/app-settings';
import TablePageHeader from '../../components/TablePageHeader';
import { useTableRows } from '../../lib/useTableRows';
import { useCurrencySymbol } from '../../lib/useCurrencySymbol';
import UsagesTable from './UsagesTable';
import { COMMISSION_OFFER_CURRENCY, COMMISSION_OFFER_USAGES_TABLE, type OfferUsage } from './queries';

/** Loyalty > Commission Offers > Pods — every pod that used an offer, across all the campaigns. */
export default function UsagesPage() {
  const { t } = useTranslation();
  const symbol = useCurrencySymbol(COMMISSION_OFFER_CURRENCY);
  const { total, fetchRows } = useTableRows<OfferUsage>(COMMISSION_OFFER_USAGES_TABLE, 'commissionOfferUsagesTable');
  return (
    <Stack spacing={2.5}>
      <TablePageHeader icon={<EventAvailableIcon color="primary" />} title={t('loyalty.commissionOffers.usageTitle')} total={total} />
      <UsagesTable tableId="loyalty-commission-offer-usages" fetchRows={fetchRows} symbol={symbol} showOffer />
    </Stack>
  );
}
