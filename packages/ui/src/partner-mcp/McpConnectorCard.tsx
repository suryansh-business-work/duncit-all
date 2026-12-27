import type { ReactNode } from 'react';
import { Alert, Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { mcpConnectorCopy, mcpSnippets, type PartnerMcpConnectorView } from '@duncit/utils';
import { CodeBlock } from '../CodeBlock';
import { CopyButton } from '../CopyButton';
import { useTranslation } from '../i18n/useTranslation';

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

interface Props {
  connector: PartnerMcpConnectorView;
  /** Beside "comes with the AI Smart Plus plan": where this surface shows the plans. */
  plansAction: ReactNode;
}

/** One partner connector: how to add it to an assistant (or why it is locked), what it manages and what to ask. */
export default function McpConnectorCard({ connector, plansAction }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = mcpConnectorCopy(connector.key);
  const byPlan = connector.locked_reason === 'PLAN';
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
            <Alert severity="info" action={byPlan ? plansAction : undefined}>
              {t(byPlan ? 'partners.mcp.lockedPlan' : 'partners.mcp.lockedFlag')}
            </Alert>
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
