import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { CRM_EVIDENCE_CONFIDENCE_KEY, CRM_EVIDENCE_METHOD_KEY, crmEvidenceFreshness } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import { LeadDetailRow } from '../LeadDetailCard';
import ExternalLink from '../ExternalLink';
import { VIA_KEY, keyOr } from '../lead-quality/qualityLabels';
import type { QualityEvidence } from './qualityTypes';

const SUBTLE = { color: 'text.secondary' } as const;

/**
 * The recorded decision behind one item: what proves it, the source and the
 * further posts it rests on, notes, how it was reached and how sure it is,
 * whether an automatic finding is still fresh, a check that disagrees with a
 * person's decision, and who decided it how and when.
 */
export default function ItemEvidence({ evidence }: Readonly<{ evidence: QualityEvidence | undefined }>) {
  const { t } = useTranslation();
  if (!evidence) {
    return (
      <Typography variant="caption" sx={SUBTLE}>
        {t('crm.leadQualityTab.noEvidence')}
      </Typography>
    );
  }
  const freshness = crmEvidenceFreshness(evidence.expires_at);
  const extra = (evidence.sources ?? []).filter((url) => url !== evidence.source_url);
  return (
    <Box sx={{ pl: 1.5, borderLeft: 2, borderColor: 'divider' }}>
      <LeadDetailRow label={t('crm.leadQualityTab.evidence')} value={evidence.evidence} />
      <LeadDetailRow label={t('crm.leadQualityTab.source')} value={evidence.source_url ? <ExternalLink href={evidence.source_url} /> : ''} />
      {extra.length > 0 && (
        <LeadDetailRow
          label={t('crm.leadQualityTab.moreSources')}
          value={
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              {extra.map((url) => (
                <ExternalLink key={url} href={url} />
              ))}
            </Stack>
          }
        />
      )}
      {evidence.notes && <LeadDetailRow label={t('crm.leadQualityTab.notes')} value={evidence.notes} />}
      {evidence.conflict && (
        <Alert severity="warning" sx={{ my: 0.5 }} data-testid={`lead-quality-conflict-${evidence.item_key}`}>
          <strong>{t('crm.leadQualityTab.conflict')}</strong> — {evidence.conflict}
        </Alert>
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.5 }}>
        {evidence.method && evidence.confidence && (
          <Chip
            size="small"
            variant="outlined"
            label={t('crm.leadQualityTab.provenance', {
              vars: {
                method: t(keyOr(CRM_EVIDENCE_METHOD_KEY, evidence.method, 'crm.leadQualityTab.methodManual')),
                confidence: t(keyOr(CRM_EVIDENCE_CONFIDENCE_KEY, evidence.confidence, 'crm.leadQualityTab.confidenceLow')),
              },
            })}
          />
        )}
        {freshness && evidence.expires_at && (
          <Chip
            size="small"
            color={freshness === 'STALE' ? 'warning' : 'default'}
            label={t(freshness === 'STALE' ? 'crm.leadQualityTab.evidenceStale' : 'crm.leadQualityTab.evidenceFresh', { vars: { date: formatDateTime(evidence.expires_at) } })}
            data-testid={`lead-quality-freshness-${evidence.item_key}`}
          />
        )}
        {evidence.source_published_at && (
          <Typography variant="caption" sx={SUBTLE}>
            {t('crm.leadQualityTab.sourcePosted', { vars: { date: formatDateTime(evidence.source_published_at) } })}
          </Typography>
        )}
      </Stack>
      <Typography variant="caption" sx={SUBTLE}>
        {t('crm.leadQualityTab.decidedBy', {
          vars: {
            via: t(keyOr(VIA_KEY, evidence.via, 'crm.leadQuality.viaManual')),
            name: evidence.actor.name,
            date: formatDateTime(evidence.decided_at),
          },
        })}
      </Typography>
    </Box>
  );
}
