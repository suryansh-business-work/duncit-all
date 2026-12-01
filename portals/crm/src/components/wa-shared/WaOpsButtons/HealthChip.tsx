import { Box, Chip, Tooltip } from '@mui/material';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import { useTranslation } from '@duncit/shell';
import { waHealthView } from '@duncit/utils';
import { reasonText } from '../reasonText';
import type { WaSafetyView } from '../waOps.gql';

/** How safe it is to send from the linked number now; hover or focus lists what limits it. */
export default function HealthChip({ safety }: Readonly<{ safety: WaSafetyView | undefined }>) {
  const { t } = useTranslation();
  if (!safety) return <Chip size="small" variant="outlined" icon={<MonitorHeartIcon />} label={t('crmWaGen.ops.healthUnknown')} />;
  const view = waHealthView(safety.health);
  const reasons = safety.reasons.map((code) => reasonText(t, code));
  const tip =
    reasons.length === 0 ? (
      t('crmWaGen.ops.healthFine')
    ) : (
      <Box component="ul" sx={{ m: 0, pl: 2 }}>
        {reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </Box>
    );
  return (
    <Tooltip title={tip} describeChild>
      <Chip
        size="small"
        color={view.tone}
        icon={<MonitorHeartIcon />}
        label={t('crmWaGen.ops.health', { vars: { health: t(view.labelKey) } })}
        tabIndex={0}
        data-testid="wa-health"
      />
    </Tooltip>
  );
}
