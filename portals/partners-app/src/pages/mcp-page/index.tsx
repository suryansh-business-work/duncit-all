import { Alert, Box, Button, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { fireAndForget, logs } from '@duncit/logs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '../../i18n';
import McpConnectorCard from './McpConnectorCard';
import { heldConnectors } from './mcp';
import { MY_PARTNER_MCP_CONNECTORS, type MyPartnerMcpConnectorsData } from './queries';

const SAFETY_KEYS = ['partners.mcp.safetyReason', 'partners.mcp.safetyConfirm', 'partners.mcp.safetyRevoke'] as const;

/** What MCP is and the safety rules every partner connector follows. */
function McpIntro() {
  const { t } = useTranslation();
  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent>
        <Stack spacing={1.5}>
          <Box>
            <Typography variant="subtitle1" component="h2">
              {t('partners.mcp.introTitle')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('partners.mcp.intro')}
            </Typography>
          </Box>
          <Box>
            <Typography variant="subtitle2" component="h2">
              {t('partners.mcp.safetyTitle')}
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
              {SAFETY_KEYS.map((key) => (
                <Typography component="li" variant="body2" key={key} sx={{ color: 'text.secondary' }}>
                  {t(key)}
                </Typography>
              ))}
            </Box>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

/**
 * MCP: connect Claude or ChatGPT to the studios the partner runs. One card per
 * studio connector they hold — ready to add, or locked with the reason. Every
 * signed-in partner may open it; the server decides what each card allows.
 */
export default function McpPage() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<MyPartnerMcpConnectorsData>(MY_PARTNER_MCP_CONNECTORS);
  const connectors = heldConnectors(data?.myPartnerMcpConnectors ?? []);

  const retry = () => fireAndForget(refetch(), logs.portal['partners-app'], 'McpPage', 'retry');

  const body = () => {
    if (loading && !data) {
      return (
        <Stack spacing={2} role="status" aria-label={t('partners.mcp.loading')}>
          <Skeleton variant="rounded" height={160} />
          <Skeleton variant="rounded" height={160} />
        </Stack>
      );
    }
    if (error) {
      return (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={retry}>
              {t('partners.mcp.retry')}
            </Button>
          }
        >
          {t('partners.mcp.loadFailed')}
        </Alert>
      );
    }
    if (connectors.length === 0) return <Alert severity="info">{t('partners.mcp.empty')}</Alert>;
    return connectors.map((connector) => <McpConnectorCard key={connector.key} connector={connector} />);
  };

  return (
    <Stack spacing={2}>
      <PageHeader title={t('partners.mcp.title')} subtitle={t('partners.mcp.subtitle')} />
      <McpIntro />
      {body()}
    </Stack>
  );
}
