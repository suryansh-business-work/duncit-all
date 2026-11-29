import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import { CRM_DIAGNOSTIC_KEY, crmFormatDelta } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import ExternalLink from '../ExternalLink';
import { STATUS_COLOR, STATUS_KEY, keyOr } from '../lead-quality/qualityLabels';
import type { LeadQualityPreview } from '../../api/leadQuality.gql';
import { formatPoints } from './qualityFormat';

const SUBTLE = { color: 'text.secondary' } as const;

/** A preview's outcome: the score before and after, each item that would change and why, and what could not be checked. */
export default function PreviewResult({ preview }: Readonly<{ preview: LeadQualityPreview }>) {
  const { t } = useTranslation();
  const status = (value: string) => t(keyOr(STATUS_KEY, value, 'crm.leadQuality.statusPending'));
  return (
    <Stack spacing={1.5} data-testid="lead-quality-preview-result">
      <Typography variant="h6" component="p" sx={{ fontWeight: 700 }}>
        {t('crm.leadQualityTab.previewScore', {
          vars: { before: formatPoints(preview.before?.score ?? 0), after: formatPoints(preview.after.score), delta: crmFormatDelta(preview.score_delta) },
        })}
      </Typography>
      {preview.changes.length === 0 ? (
        <Typography variant="body2">{t('crm.leadQualityTab.previewNoChanges')}</Typography>
      ) : (
        <Stack component="ul" spacing={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {preview.changes.map((change) => (
            <Box component="li" key={change.item_key} data-testid={`lead-quality-preview-change-${change.item_key}`}>
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {t('crm.leadQualityTab.previewChange', { vars: { item: change.name, before: status(change.status_before), after: status(change.status_after) } })}
                </Typography>
                <Chip size="small" color={STATUS_COLOR[change.status_after] ?? 'default'} label={formatPoints(change.points)} />
              </Stack>
              {change.evidence && (
                <Typography variant="caption" component="p" sx={SUBTLE}>
                  {change.evidence}
                </Typography>
              )}
              {change.source_url && <ExternalLink href={change.source_url} />}
            </Box>
          ))}
        </Stack>
      )}
      {preview.diagnostics.map((d) => (
        <Alert key={d.code} severity="info">
          <strong>{t(keyOr(CRM_DIAGNOSTIC_KEY, d.code, 'crm.leadQualityTab.diagApiRestricted'))}</strong> — {d.message}
        </Alert>
      ))}
      {preview.skipped_checks.length > 0 && (
        <Alert severity="warning">
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {preview.skipped_checks.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </Box>
        </Alert>
      )}
      <Typography variant="caption" sx={SUBTLE}>
        {t('crm.leadQualityTab.previewNotSaved')}
      </Typography>
    </Stack>
  );
}
