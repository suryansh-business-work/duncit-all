import { Box, Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import StageToneDot from '../../../components/StageToneDot';
import type { LeadStageSuggestion } from '../../../api/leadStages.gql';

interface Props {
  suggestion: LeadStageSuggestion;
  savedIds: ReadonlySet<string>;
}

/** The AI's stage list in funnel order, each marked as keeping a current stage or new, and why. */
export default function SuggestionList({ suggestion, savedIds }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} data-testid="stages-ai-suggestion">
      <Box component="ol" sx={{ m: 0, pl: 3 }}>
        {suggestion.stages.map((stage, index) => {
          const keeps = stage.id ? savedIds.has(stage.id) : false;
          return (
            <Box component="li" key={stage.name} sx={{ mb: 1 }} data-testid={`stages-ai-stage-${index}`}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <StageToneDot tone={stage.tone} />
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {stage.name}
                </Typography>
                <Chip size="small" variant="outlined" label={t(`crmFunnel.outcome.${stage.outcome}`)} />
                <Chip size="small" color={keeps ? 'default' : 'info'} label={keeps ? t('crmFunnel.stages.ai.keeps') : t('crmFunnel.stages.ai.isNew')} />
              </Stack>
              {stage.description && (
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {stage.description}
                </Typography>
              )}
            </Box>
          );
        })}
      </Box>
      <div>
        <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
          {t('crmFunnel.stages.ai.reason')}
        </Typography>
        <Typography variant="body2">{suggestion.reason}</Typography>
      </div>
    </Stack>
  );
}
