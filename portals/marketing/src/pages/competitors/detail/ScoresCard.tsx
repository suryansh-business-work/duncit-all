import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { DimensionName, ScoreChip, toneOf } from '../bits';
import { DIMENSION_LABEL } from '../copy';
import { useCompetitorFormat } from '../format';
import type { BusinessScore, DimensionScore } from '../types';

/** One dimension as a bar; a bar is drawn only for something that was measured. */
function DimensionBar({ dimension }: Readonly<{ dimension: DimensionScore }>) {
  const { t } = useTranslation();
  const { score } = useCompetitorFormat();
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
        <Typography variant="body2" component="div">
          <DimensionName dimension={dimension.key} />
        </Typography>
        <Typography variant="body2" sx={{ color: dimension.score === null ? 'text.secondary' : 'text.primary' }}>
          {score(dimension.score)}
        </Typography>
      </Stack>
      {dimension.score !== null && <LinearProgress variant="determinate" value={dimension.score} color={toneOf(dimension.score)} aria-label={t(DIMENSION_LABEL[dimension.key])} />}
    </Box>
  );
}

/** How a competitor scores in one business, beside Duncit there. */
export default function ScoresCard({ score }: Readonly<{ score: BusinessScore }>) {
  const { t } = useTranslation();
  const { rank, percent } = useCompetitorFormat();
  return (
    <SectionCard
      title={t('marketing.competitors.detail.scoreIn', { vars: { business: score.business_name } })}
      subtitle={t('marketing.competitors.detail.scoreLine', { vars: { rank: rank(score.rank, score.ranked), percent: percent(score.coverage_pct) } })}
      action={
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <ScoreChip score={score.overall} testId="competitor-score" />
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.competitors.vsDuncit')}
          </Typography>
          <ScoreChip score={score.own_score} testId="own-score" />
        </Stack>
      }
    >
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
        {score.dimensions.map((dimension) => (
          <DimensionBar key={dimension.key} dimension={dimension} />
        ))}
      </Box>
    </SectionCard>
  );
}
