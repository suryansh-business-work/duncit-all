import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { LeadQualityDetails } from '../../api/leadQuality.gql';
import QualityScoreRing from '../lead-quality/QualityScoreRing';
import { QUALIFICATION_COLOR, QUALIFICATION_KEY, VERIFICATION_KEY, keyOr } from '../lead-quality/qualityLabels';
import type { LeadQualityActions } from './useLeadQualityActions';
import QualityActions from './QualityActions';
import QualityDiagnostics from './QualityDiagnostics';
import { formatPoints } from './qualityFormat';
import QualityGates from './QualityGates';
import QualityNotices from './QualityNotices';

interface Props {
  details: LeadQualityDetails;
  actions: LeadQualityActions;
  onPreview: () => void;
}

const SUBTLE = { color: 'text.secondary' } as const;

/** The score at a glance: the large ring, its classification, qualification, verification, gates and the recalculate actions. */
export default function QualitySummary({ details, actions, onPreview }: Readonly<Props>) {
  const { t } = useTranslation();
  const { result } = details;

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5} sx={{ alignItems: { sm: 'center' } }}>
          <QualityScoreRing size="large" score={result?.score ?? null} tone={result?.tone} label={result?.classification_label} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography component="h2" variant="h6" sx={{ fontWeight: 800 }} data-testid="lead-quality-classification">
              {result ? result.classification_label : t('crm.leadQuality.notScored')}
            </Typography>
            {result && (
              <>
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 1 }}>
                  <Chip
                    size="small"
                    color={QUALIFICATION_COLOR[result.qualification] ?? 'default'}
                    label={t(keyOr(QUALIFICATION_KEY, result.qualification, 'crm.leadQuality.pendingVerification'))}
                    data-testid="lead-quality-qualification"
                  />
                  <Chip
                    size="small"
                    variant="outlined"
                    label={t(keyOr(VERIFICATION_KEY, result.verification, 'crm.leadQuality.verificationPending'))}
                    data-testid="lead-quality-verification"
                  />
                </Stack>
                <Typography variant="body2" sx={{ ...SUBTLE, mt: 1 }}>
                  {t('crm.leadQualityTab.itemCounts', {
                    vars: { verified: result.verified_items, pending: result.pending_items, failed: result.failed_items },
                  })}
                </Typography>
                {result.potential_score > result.score && (
                  <Typography variant="body2" sx={SUBTLE}>
                    {t('crm.leadQualityTab.potentialScore', { vars: { score: formatPoints(result.potential_score) } })}
                  </Typography>
                )}
                <Typography variant="body2" sx={SUBTLE}>
                  {result.min_qualification_score == null
                    ? t('crm.leadQualityTab.qualifiesOnGates')
                    : t('crm.leadQualityTab.qualifiesAt', { vars: { score: formatPoints(result.min_qualification_score) } })}
                </Typography>
              </>
            )}
            {result && details.completeness_pct != null && (
              <Typography variant="body2" sx={SUBTLE} data-testid="lead-quality-completeness">
                {t('crm.leadQualityTab.completeness', { vars: { pct: details.completeness_pct } })}
              </Typography>
            )}
            {details.intel_checked_at && (
              <Typography variant="caption" component="p" sx={SUBTLE}>
                {t('crm.leadQualityTab.intelCheckedAt', { vars: { date: formatDateTime(details.intel_checked_at) } })}
              </Typography>
            )}
            {details.scored_at && (
              <Typography variant="caption" sx={SUBTLE}>
                {t('crm.leadQualityTab.scoredAt', {
                  vars: { date: formatDateTime(details.scored_at), version: details.scored_version ?? '—' },
                })}
              </Typography>
            )}
          </Box>
          <QualityActions actions={actions} onPreview={onPreview} />
        </Stack>
        <QualityNotices details={details} skipped={actions.skipped} error={actions.error} />
        <QualityDiagnostics diagnostics={details.diagnostics ?? []} />
        {result && <QualityGates gates={result.gates} />}
      </CardContent>
    </Card>
  );
}
