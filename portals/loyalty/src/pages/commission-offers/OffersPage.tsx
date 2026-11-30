import { Link as RouterLink, useNavigate } from 'react-router';
import { Alert, Stack } from '@mui/material';
import HandshakeIcon from '@mui/icons-material/Handshake';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import TablePageHeader from '../../components/TablePageHeader';
import { useTableRows } from '../../lib/useTableRows';
import { useCanWrite } from '../../lib/roles';
import { useCurrencySymbol } from '../../lib/useCurrencySymbol';
import OffersTable from './OffersTable';
import { NEW_OFFER_PATH, offerPath } from './paths';
import { COMMISSION_OFFER_CURRENCY, COMMISSION_OFFERS_TABLE, type CommissionOffer } from './queries';

/** Loyalty > Commission Offers — every campaign that takes Duncit's charges off chosen hosts' and venues' pods. */
export default function OffersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canWrite = useCanWrite();
  const symbol = useCurrencySymbol(COMMISSION_OFFER_CURRENCY);
  const { total, fetchRows } = useTableRows<CommissionOffer>(COMMISSION_OFFERS_TABLE, 'commissionOffersTable');
  return (
    <Stack spacing={2.5}>
      <TablePageHeader
        icon={<HandshakeIcon color="primary" />}
        title={t('loyalty.commissionOffers.listTitle')}
        total={total}
        actions={
          canWrite ? (
            <DuncitButton component={RouterLink} to={NEW_OFFER_PATH} variant="contained" startIcon={<AddIcon />}>
              {t('loyalty.commissionOffers.newCta')}
            </DuncitButton>
          ) : undefined
        }
      />
      <Alert severity="info">{t('loyalty.commissionOffers.explainer')}</Alert>
      <OffersTable fetchRows={fetchRows} symbol={symbol} onRowClick={(row) => navigate(offerPath(row.id))} />
    </Stack>
  );
}
