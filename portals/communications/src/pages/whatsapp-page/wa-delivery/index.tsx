import { Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import DeliveryLog from './DeliveryLog';
import DeliveryStats from './DeliveryStats';

/** WhatsApp › AiSensy › Delivery: the funnel for a window, then every message in it. */
export default function WaDelivery() {
  const { t } = useTranslation();
  return (
    <>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {t('waDelivery.intro')}
      </Typography>
      <DeliveryStats />
      <DeliveryLog />
    </>
  );
}

export { default as WebhookLogs } from './WebhookLogs';
export { default as DeliveryDiagnostics } from './DeliveryDiagnostics';
