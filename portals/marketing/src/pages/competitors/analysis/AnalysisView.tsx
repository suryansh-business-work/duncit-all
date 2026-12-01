import { Link as RouterLink } from 'react-router';
import { Box, Chip, Divider, Link, Stack, Typography } from '@mui/material';
import { SectionCard, StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { Bullets, EvidenceList, Line } from '../bits';
import { AREA_LABEL, IMPACT_COLORS, LEVEL_LABEL } from '../copy';
import { useCompetitorFormat } from '../format';
import { competitorPath } from '../paths';
import type { Analysis, Point, Ranked } from '../types';

interface PointProps {
  point: Point;
  names: readonly Ranked[];
}

/** One point: what they do, what we do, the gap, what to do about it, and what it rests on. */
function PointCard({ point, names }: Readonly<PointProps>) {
  const { t } = useTranslation();
  const named = names.filter(({ owner, owner_id }) => owner === 'COMPETITOR' && point.competitor_ids.includes(owner_id));
  return (
    <SectionCard
      title={point.title}
      action={
        <Stack direction="row" spacing={0.5}>
          <Chip size="small" variant="outlined" label={t(AREA_LABEL[point.area])} />
          <StatusChip status={point.impact} colorMap={IMPACT_COLORS} label={t('marketing.competitors.impactIs', { vars: { level: t(LEVEL_LABEL[point.impact]) } })} />
        </Stack>
      }
    >
      <Stack spacing={1.25} data-testid="analysis-point">
        {named.length > 0 && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {named.map(({ owner_id, name }) => (
              <Link key={owner_id} component={RouterLink} to={competitorPath(owner_id)} variant="body2">
                {name}
              </Link>
            ))}
          </Stack>
        )}
        <Line title={t('marketing.competitors.analysis.theyDo')} text={point.competitors_do} />
        <Line title={t('marketing.competitors.analysis.weDo')} text={point.we_do} />
        <Line title={t('marketing.competitors.analysis.gap')} text={point.gap} />
        <Line title={t('marketing.competitors.analysis.recommendation')} text={point.recommendation} />
        <EvidenceList evidence={point.evidence} />
      </Stack>
    </SectionCard>
  );
}

interface Props {
  analysis: Analysis;
  /** Who the points may name. */
  names: readonly Ranked[];
}

/** One comparison, as the AI wrote it: the headline, the points with their evidence, and Duncit's strengths and weaknesses. */
export default function AnalysisView({ analysis, names }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { outOf } = useCompetitorFormat();
  const when = analysis.created_at ? formatDateTime(analysis.created_at) : '';
  return (
    <Stack spacing={2} data-testid="analysis-view">
      <SectionCard
        title={analysis.headline || t('marketing.competitors.analysis.title')}
        subtitle={[when, t('marketing.competitors.analysis.ownScore', { vars: { score: outOf(analysis.own_score) } }), t('marketing.competitors.analysis.added', { vars: { count: String(analysis.suggestion_count) } })].filter(Boolean).join(' · ')}
      >
        <Stack spacing={2}>
          <Typography variant="body1">{analysis.summary}</Typography>
          <Divider />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
            <Bullets title={t('marketing.competitors.strengths')} items={analysis.strengths} />
            <Bullets title={t('marketing.competitors.weaknesses')} items={analysis.weaknesses} />
            <Bullets title={t('marketing.competitors.opportunities')} items={analysis.opportunities} />
            <Bullets title={t('marketing.competitors.threats')} items={analysis.threats} />
          </Box>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('marketing.competitors.analysis.byAi')}
          </Typography>
        </Stack>
      </SectionCard>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
        {analysis.points.map((point) => (
          <PointCard key={`${point.area}-${point.title}`} point={point} names={names} />
        ))}
      </Box>
    </Stack>
  );
}
