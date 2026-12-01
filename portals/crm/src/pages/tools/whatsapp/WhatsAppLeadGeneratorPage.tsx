import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import WaOpsButtons from '../../../components/wa-shared/WaOpsButtons';
import type { WaAccount } from '../../../components/wa-shared/waAccounts.gql';
import { WA_LEAD_STATS, type WaLeadStats } from './whatsappQueries';
import WhatsAppAccounts from './accounts';
import { useWaAccounts } from './accounts/useWaAccounts';
import WhatsAppBrowser from './browser';

/** The tables when there is something to show: a connected number, or contacts from the last extraction. */
function Tools({ accounts }: Readonly<{ accounts: readonly WaAccount[] }>) {
  const { t } = useTranslation();
  const connected = accounts.some((account) => account.status === 'CONNECTED');
  const { data } = useQuery<{ waLeadStats: WaLeadStats }>(WA_LEAD_STATS, { skip: connected, fetchPolicy: 'cache-and-network' });
  const cached = data?.waLeadStats;
  const hasCache = !!cached && cached.total_contacts + cached.total_groups + cached.total_communities > 0;
  if (connected || hasCache) return <WhatsAppBrowser accounts={accounts} />;
  return <Alert severity="info">{t('crmWaGen.page.connectHint')}</Alert>;
}

/**
 * WhatsApp Lead Generator — links WhatsApp accounts through the OpenWA gateway (its address and key
 * stay on the server; with nothing connected the QR to scan is already on screen), then shows everyone,
 * every group and every community they know, all together or one account's. Nothing becomes a lead
 * until a person filters, selects and adds it.
 */
export default function WhatsAppLeadGeneratorPage() {
  const { t } = useTranslation();
  const wa = useWaAccounts();

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack
        direction="row"
        spacing={1.25}
        useFlexGap
        sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', mb: 2 }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
          <WhatsAppIcon color="success" />
          <Typography component="h1" variant="h5" sx={{ fontWeight: 800 }}>
            {t('shell.nav.whatsappLeadGenerator')}
          </Typography>
        </Stack>
        <WaOpsButtons />
      </Stack>

      <QueryGuard loading={wa.loading} error={wa.error} loadingLabel={t('crmWaGen.accounts.title')}>
        {() => (
          <Stack spacing={2}>
            <WhatsAppAccounts wa={wa} />
            <Tools accounts={wa.accounts} />
          </Stack>
        )}
      </QueryGuard>
    </Box>
  );
}
