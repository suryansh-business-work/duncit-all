import { useQuery } from '@apollo/client/react';
import { Button, Stack } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { fireAndForget, logs } from '@duncit/logs';
import { PartnerMcpConnections } from '@duncit/ui';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import { MY_PARTNER_MCP_CONNECTORS } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * /mcp: connect Claude or ChatGPT to the studios the partner runs — the Partner
 * console's page on mWeb. The server decides what each card allows; the plan
 * that opens Venue MCP is bought on Plans.
 */
export default function McpPage() {
  const { t } = useTranslation();
  const { data, error, refetch } = useQuery(MY_PARTNER_MCP_CONNECTORS);
  return (
    <Stack spacing={2} sx={{ maxWidth: 760, mx: 'auto', width: '100%', ...RISE_CHILDREN_SX }} data-testid="mcp-page">
      <StudioPageHeader title={t('partners.mcp.title')} info={t('studioMenu.info.mcp')} />
      <PartnerMcpConnections
        connectors={data?.myPartnerMcpConnectors}
        failed={Boolean(error)}
        onRetry={() => fireAndForget(refetch(), logs.mWeb, 'McpPage', 'retry')}
        plansAction={
          <Button color="inherit" size="small" component={RouterLink} to="/venues/plans">
            {t('partners.mcp.seePlans')}
          </Button>
        }
      />
    </Stack>
  );
}
