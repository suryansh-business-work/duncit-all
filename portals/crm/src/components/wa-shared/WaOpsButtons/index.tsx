import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Badge, Stack } from '@mui/material';
import ListAltIcon from '@mui/icons-material/ListAlt';
import SpeedIcon from '@mui/icons-material/Speed';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import WaLogsDialog from '../WaLogsDialog';
import WaSafetyDialog from '../WaSafetyDialog';
import { WA_HEADER_POLL_MS, WA_OPS_STATUS, type WaOpsStatusData } from '../waOps.gql';
import HealthChip from './HealthChip';

type Panel = 'limits' | 'logs' | null;

/** The WhatsApp pages' header actions: the number's health, the sending limits and the gateway logs. */
export default function WaOpsButtons() {
  const { t } = useTranslation();
  const [panel, setPanel] = useState<Panel>(null);
  const { data } = useQuery<WaOpsStatusData>(WA_OPS_STATUS, { fetchPolicy: 'cache-and-network', pollInterval: WA_HEADER_POLL_MS });
  const summary = data?.waLogSummary;
  const open = (summary?.open_errors ?? 0) + (summary?.open_warnings ?? 0);
  const close = () => setPanel(null);

  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <HealthChip safety={data?.waSafety} />
      <DuncitButton size="small" variant="outlined" startIcon={<SpeedIcon />} onClick={() => setPanel('limits')}>
        {t('crmWaGen.ops.limits')}
      </DuncitButton>
      <Badge badgeContent={open} max={99} color={summary?.open_errors ? 'error' : 'warning'}>
        <DuncitButton
          size="small"
          variant="outlined"
          startIcon={<ListAltIcon />}
          aria-label={open > 0 ? t('crmWaGen.ops.logsOpen', { count: open }) : t('crmWaGen.ops.logs')}
          onClick={() => setPanel('logs')}
        >
          {t('crmWaGen.ops.logs')}
        </DuncitButton>
      </Badge>
      <WaSafetyDialog open={panel === 'limits'} onClose={close} />
      <WaLogsDialog open={panel === 'logs'} onClose={close} />
    </Stack>
  );
}
