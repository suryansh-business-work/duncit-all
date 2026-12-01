import { useCallback, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import WaOpsButtons from '../../../components/wa-shared/WaOpsButtons';
import { WA_CONNECTION, WA_LEAD_STATS, type WaConnection, type WaLeadStats } from './whatsappQueries';
import WhatsAppConnectCard from './WhatsAppConnectCard';
import WhatsAppBrowser from './browser';

/** The tables when there is something to show: a linked number, or contacts from the last extraction. */
function Tools({ connected }: Readonly<{ connected: boolean }>) {
  const { t } = useTranslation();
  const { data } = useQuery<{ waLeadStats: WaLeadStats }>(WA_LEAD_STATS, { skip: connected, fetchPolicy: 'cache-and-network' });
  const cached = data?.waLeadStats;
  const hasCache = !!cached && cached.total_contacts + cached.total_groups + cached.total_communities > 0;
  if (connected || hasCache) return <WhatsAppBrowser connected={connected} />;
  return <Alert severity="info">{t('crmWaGen.page.connectHint')}</Alert>;
}

/**
 * WhatsApp Lead Generator — links a WhatsApp account through the OpenWA gateway
 * (a two-step stepper: gateway URL + API key, then Connect and scan the QR), then
 * shows everyone, every group and every community it extracted. Nothing becomes a
 * lead until a person filters, selects and adds it.
 */
export default function WhatsAppLeadGeneratorPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ waConnection: WaConnection }>(WA_CONNECTION, {
    fetchPolicy: 'cache-and-network',
  });
  const connection = data?.waConnection;

  const handleChanged = useCallback(() => {
    refetch().catch((e: unknown) =>
      logs.portal['crm'].error('WhatsAppLeadGeneratorPage', 'handleChanged', {
        error: e,
        msg: 'waConnection refetch failed',
      }),
    );
  }, [refetch]);

  let body: ReactNode = null;
  if ((loading && !connection) || error) {
    body = <QueryGuard loading={loading && !connection} error={error} errorText={error?.message} />;
  } else if (connection) {
    body = (
      <Stack spacing={2}>
        <WhatsAppConnectCard connection={connection} onChanged={handleChanged} />
        <Tools connected={connection.status === 'CONNECTED'} />
      </Stack>
    );
  }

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

      {body}
    </Box>
  );
}
