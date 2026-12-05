import { Alert, Box, Chip, Stack, Typography, type ChipProps } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { CrmLeadFunnelActionPriority } from '@duncit/gql-types';
import type { FunnelInsight } from '../../api/leadStages.gql';

const PRIORITY_COLOR: Readonly<Record<CrmLeadFunnelActionPriority, ChipProps['color']>> = { HIGH: 'error', MEDIUM: 'warning', LOW: 'info' };

function Heading({ children }: Readonly<{ children: string }>) {
  return (
    <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
      {children}
    </Typography>
  );
}

/** What the AI made of the funnel: summary, bottleneck, prioritised actions and risks. */
export default function InsightsResult({ insight }: Readonly<{ insight: FunnelInsight }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} data-testid="funnel-ai-result">
      <div>
        <Heading>{t('crmFunnel.ai.summary')}</Heading>
        <Typography variant="body2">{insight.summary}</Typography>
      </div>
      {insight.bottleneck && (
        <Alert severity="warning" data-testid="funnel-ai-bottleneck">
          {t('crmFunnel.ai.bottleneck', { vars: { stage: insight.bottleneck } })}
        </Alert>
      )}
      {insight.actions.length > 0 && (
        <div>
          <Heading>{t('crmFunnel.ai.actions')}</Heading>
          <Stack component="ul" spacing={1} sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {insight.actions.map((action) => (
              <Box component="li" key={`${action.priority}-${action.title}`}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Chip size="small" color={PRIORITY_COLOR[action.priority]} label={t(`crmFunnel.ai.priority.${action.priority}`)} />
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {action.title}
                  </Typography>
                </Stack>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {action.detail}
                </Typography>
              </Box>
            ))}
          </Stack>
        </div>
      )}
      {insight.risks.length > 0 && (
        <div>
          <Heading>{t('crmFunnel.ai.risks')}</Heading>
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {insight.risks.map((risk) => (
              <Typography component="li" variant="body2" key={risk}>
                {risk}
              </Typography>
            ))}
          </Box>
        </div>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('crmFunnel.ai.generated', { vars: { time: formatDateTime(insight.generated_at) } })}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('crmFunnel.ai.disclaimer')}
      </Typography>
    </Stack>
  );
}
