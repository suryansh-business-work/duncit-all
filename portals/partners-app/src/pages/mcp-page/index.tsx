import { Button, Stack } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import { PageHeader, PartnerMcpConnections } from '@duncit/ui';
import { VENUE_PLANS_PATH } from '@duncit/utils';
import { useTranslation } from '../../i18n';
import { urlConfigs } from '../../config/url-configs';
import { MY_PARTNER_MCP_CONNECTORS } from './queries';

/**
 * MCP: connect Claude or ChatGPT to the studios the partner runs. Every
 * signed-in partner may open it; the server decides what each card allows.
 */
export default function McpPage() {
  const { t } = useTranslation();
  const { data, error, refetch } = useQuery(MY_PARTNER_MCP_CONNECTORS);
  return (
    <Stack spacing={2}>
      <PageHeader title={t('partners.mcp.title')} subtitle={t('partners.mcp.subtitle')} />
      <PartnerMcpConnections
        connectors={data?.myPartnerMcpConnectors}
        failed={Boolean(error)}
        onRetry={() => fireAndForget(refetch(), logs.portal['partners-app'], 'McpPage', 'retry')}
        plansAction={
          <Button color="inherit" size="small" href={`${urlConfigs.mainSiteUrl}${VENUE_PLANS_PATH}`} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNewIcon />}>
            {t('partners.mcp.seePlans')}
          </Button>
        }
      />
    </Stack>
  );
}
