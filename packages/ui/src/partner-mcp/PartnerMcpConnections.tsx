import type { ReactNode } from 'react';
import { Alert, Box, Button, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { heldMcpConnectors, MCP_SAFETY_KEYS, type PartnerMcpConnectorView } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import McpConnectorCard from './McpConnectorCard';

export interface PartnerMcpConnectionsProps {
  /** The signed-in partner's connectors; `undefined` until they load. */
  connectors: readonly PartnerMcpConnectorView[] | undefined;
  failed: boolean;
  onRetry: () => void;
  /** Beside "comes with the AI Smart Plus plan": where this surface shows the plans. */
  plansAction: ReactNode;
}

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
              {MCP_SAFETY_KEYS.map((key) => (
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

function ConnectorList({ connectors, failed, onRetry, plansAction }: Readonly<PartnerMcpConnectionsProps>) {
  const { t } = useTranslation();
  if (failed) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            {t('partners.mcp.retry')}
          </Button>
        }
      >
        {t('partners.mcp.loadFailed')}
      </Alert>
    );
  }
  if (!connectors) {
    return (
      <Stack spacing={2} role="status" aria-label={t('partners.mcp.loading')}>
        <Skeleton variant="rounded" height={160} />
        <Skeleton variant="rounded" height={160} />
      </Stack>
    );
  }
  const held = heldMcpConnectors(connectors);
  if (held.length === 0) return <Alert severity="info">{t('partners.mcp.empty')}</Alert>;
  return held.map((connector) => <McpConnectorCard key={connector.key} connector={connector} plansAction={plansAction} />);
}

/**
 * Connecting Claude or ChatGPT to the studios the partner runs, for the Partner
 * console and mWeb: what MCP is, then one card per studio connector they hold —
 * ready to add, or locked with the reason. The host page reads the connectors
 * and draws its own header; the server decides what each card allows.
 */
export function PartnerMcpConnections(props: Readonly<PartnerMcpConnectionsProps>) {
  return (
    <Stack spacing={2} data-testid="partner-mcp">
      <McpIntro />
      <ConnectorList {...props} />
    </Stack>
  );
}
