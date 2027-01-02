import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Grid, Stack } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { PageHeader, StatCard } from '@duncit/ui';
import { ITEM_TICKET_COUNTS, type ItemTicketCounts } from '../../graphql/ecommerce';
import { useSupportSocket } from '../../lib/useSupportSocket';

const COUNTS = [
  { id: 'open', labelKey: 'support.ecommerce.countOpen' },
  { id: 'pending', labelKey: 'support.ecommerce.countPending' },
  { id: 'resolved', labelKey: 'support.ecommerce.countResolved' },
  { id: 'closed', labelKey: 'support.ecommerce.countClosed' },
] as const;

/** Where the item-problem queue stands, and what an agent must know before working it. */
export default function EcommerceOverviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, error, refetch } = useQuery<ItemTicketCounts>(ITEM_TICKET_COUNTS, {
    fetchPolicy: 'cache-and-network',
  });
  const reload = () => {
    refetch().catch(() => undefined);
  };
  useSupportSocket({ onTicketNew: reload, onTicketUpdate: reload });
  const openQueue = () => navigate('/ecommerce/issues');

  return (
    <Stack spacing={2}>
      <PageHeader title={t('support.ecommerce.overviewTitle')} subtitle={t('support.ecommerce.overviewSubtitle')} />
      <Alert severity="info">{t('support.ecommerce.storeNote')}</Alert>
      <Alert severity="warning">{t('support.ecommerce.refundWarning')}</Alert>
      {error && <Alert severity="error">{t('support.ecommerce.loadFailed')}</Alert>}
      <Grid container spacing={2}>
        {COUNTS.map(({ id, labelKey }) => (
          <Grid key={id} size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              layout="valueFirst"
              label={t(labelKey)}
              value={data?.[id].total ?? 0}
              onClick={openQueue}
              sx={{ height: '100%' }}
              testId={`ecommerce-count-${id}`}
            />
          </Grid>
        ))}
      </Grid>
      <DuncitButton variant="contained" endIcon={<ArrowForwardIcon />} onClick={openQueue} sx={{ alignSelf: 'flex-start' }}>
        {t('support.ecommerce.openQueue')}
      </DuncitButton>
    </Stack>
  );
}
