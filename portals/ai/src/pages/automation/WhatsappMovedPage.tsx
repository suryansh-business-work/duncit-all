import { useEffect } from 'react';
import { useParams } from 'react-router';
import { Alert, Box } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { PageHeader } from '@duncit/ui';
import { agentsWhatsappUrl } from './agents-link';

/**
 * The old address of the WhatsApp bots, kept so a bookmark or a shared link
 * still works: bots moved to the Agents portal, where they run on AiSensy or
 * OpenWA. The list and each bot are sent to the same place there; a local
 * build, which has no Agents twin to send to, says where to go instead.
 * Route: /automation/whatsapp and /automation/whatsapp/:flowId
 */
export default function WhatsappMovedPage() {
  const { t } = useTranslation();
  const { flowId } = useParams<{ flowId: string }>();
  const target = agentsWhatsappUrl(globalThis.location, flowId);

  useEffect(() => {
    if (target) globalThis.location.replace(target);
  }, [target]);

  return (
    <Box data-testid="automation-whatsapp-moved">
      <PageHeader title={t('ai.automation.moved.title')} sx={{ mb: 2 }} />
      <Alert severity="info" role="status">
        {target ? t('ai.automation.moved.redirecting') : t('ai.automation.moved.local')}
      </Alert>
    </Box>
  );
}
