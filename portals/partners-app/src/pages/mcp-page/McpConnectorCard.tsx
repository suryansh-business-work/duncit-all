import { Alert, Box, Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { CodeBlock, CopyButton } from '@duncit/ui';
import { VENUE_PLANS_PATH } from '@duncit/utils';
import { useTranslation } from '../../i18n';
import { urlConfigs } from '../../config/url-configs';
import { MCP_CONNECTOR_COPY, mcpSnippets } from './mcp';
import type { PartnerMcpConnector } from './queries';

/** A short titled list — what a connector manages, or what to ask it. */
function CopyList({ titleKey, keys }: Readonly<{ titleKey: string; keys: readonly string[] }>) {
  const { t } = useTranslation();
  return (
    <Box>
      <Typography variant="subtitle2" component="h3">
        {t(titleKey)}
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
        {keys.map((key) => (
          <Typography component="li" variant="body2" key={key} sx={{ color: 'text.secondary' }}>
            {t(key)}
          </Typography>
        ))}
      </Box>
    </Box>
  );
}

/** Why a connector cannot be used yet, and for the plan, where to get it. */
function LockedNotice({ connector }: Readonly<{ connector: PartnerMcpConnector }>) {
  const { t } = useTranslation();
  if (connector.locked_reason === 'PLAN') {
    return (
      <Alert
        severity="info"
        action={
          <Button color="inherit" size="small" href={`${urlConfigs.mainSiteUrl}${VENUE_PLANS_PATH}`} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNewIcon />}>
            {t('partners.mcp.seePlans')}
          </Button>
        }
      >
        {t('partners.mcp.lockedPlan')}
      </Alert>
    );
  }
  return <Alert severity="info">{t('partners.mcp.lockedFlag')}</Alert>;
}

/** One partner connector: how to add it to an assistant (or why it is locked), what it manages and what to ask. */
export default function McpConnectorCard({ connector }: Readonly<{ connector: PartnerMcpConnector }>) {
  const { t } = useTranslation();
  const copy = MCP_CONNECTOR_COPY[connector.key];
  const titleId = `mcp-connector-${connector.key}`;

  return (
    <Card variant="outlined" component="section" aria-labelledby={titleId} sx={{ borderRadius: 2 }} data-testid={titleId}>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="h6" component="h2" id={titleId}>
              {copy ? t(copy.titleKey) : connector.label}
            </Typography>
            <Chip size="small" variant="outlined" label={t('partners.mcp.toolCount', { vars: { count: connector.tool_count } })} />
          </Stack>
          {connector.accessible ? (
            mcpSnippets(connector.key, connector.url).map((snippet) => {
              const label = t(snippet.labelKey);
              return (
                <Box key={snippet.id}>
                  <Typography variant="subtitle2" component="h3" sx={{ mb: 0.5 }}>
                    {label}
                  </Typography>
                  <CodeBlock
                    code={snippet.code}
                    action={
                      <CopyButton
                        text={snippet.code}
                        label={t('partners.mcp.copy', { vars: { name: label } })}
                        doneMessage={t('partners.mcp.copied')}
                        failedMessage={t('partners.mcp.copyFailed')}
                      />
                    }
                  />
                </Box>
              );
            })
          ) : (
            <LockedNotice connector={connector} />
          )}
          {copy && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ '& > *': { flex: 1 } }}>
              <CopyList titleKey="partners.mcp.manageTitle" keys={copy.manageKeys} />
              <CopyList titleKey="partners.mcp.promptsTitle" keys={copy.promptKeys} />
            </Stack>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
