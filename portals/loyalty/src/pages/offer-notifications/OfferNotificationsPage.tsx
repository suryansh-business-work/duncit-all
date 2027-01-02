import { Link as RouterLink, useNavigate } from 'react-router';
import { Alert, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CampaignIcon from '@mui/icons-material/Campaign';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import TablePageHeader from '../../components/TablePageHeader';
import { useTableRows } from '../../lib/useTableRows';
import { useCanWrite } from '../../lib/roles';
import OfferNotificationsTable from './OfferNotificationsTable';
import { NEW_OFFER_NOTIFICATION_PATH } from './paths';
import { TIMED_OFFERS_TABLE, type TimedOffer } from './queries';

/** Loyalty > Offer Notifications — every timed offer that was pushed to members. */
export default function OfferNotificationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canWrite = useCanWrite();
  const { total, fetchRows } = useTableRows<TimedOffer>(TIMED_OFFERS_TABLE, 'timedOffersTable');
  return (
    <Stack spacing={2.5}>
      <TablePageHeader
        icon={<CampaignIcon color="primary" />}
        title={t('loyalty.offerNotifications.listTitle')}
        total={total}
        actions={
          canWrite ? (
            <DuncitButton component={RouterLink} to={NEW_OFFER_NOTIFICATION_PATH} variant="contained" startIcon={<AddIcon />}>
              {t('loyalty.offerNotifications.newCta')}
            </DuncitButton>
          ) : undefined
        }
      />
      <Alert severity="info">{t('loyalty.offerNotifications.explainer')}</Alert>
      <OfferNotificationsTable fetchRows={fetchRows} onRowClick={(row) => navigate(`/coupons/${row.id}`)} />
    </Stack>
  );
}
