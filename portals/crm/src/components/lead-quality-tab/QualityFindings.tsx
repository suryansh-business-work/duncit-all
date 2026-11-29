import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { CRM_FINDING_KIND_KEY, CRM_FINDING_SIGNAL_KEY, CRM_FINDING_STATUS_KEY, CRM_FINDING_STATUS_TONE } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import ExternalLink from '../ExternalLink';
import { keyOr } from '../lead-quality/qualityLabels';
import type { LeadQualityDetails } from '../../api/leadQuality.gql';

type Finding = NonNullable<LeadQualityDetails['findings']>[number];

const SUBTLE = { color: 'text.secondary' } as const;

/**
 * What the last deep verification read on the lead's Instagram, signal by
 * signal, with the posts it rests on. Supporting evidence for a person to use —
 * a finding never moves the score by itself.
 */
export default function QualityFindings({ findings }: Readonly<{ findings: readonly Finding[] }>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined" data-testid="lead-quality-findings">
      <CardContent>
        <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t('crm.leadQualityTab.findingsTitle')}
        </Typography>
        <Typography variant="body2" sx={{ ...SUBTLE, mb: 1.5 }}>
          {t('crm.leadQualityTab.findingsSubtitle')}
        </Typography>
        {findings.length === 0 ? (
          <Typography variant="body2" sx={SUBTLE}>
            {t('crm.leadQualityTab.findingsEmpty')}
          </Typography>
        ) : (
          <Stack component="ul" spacing={1.5} sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {findings.map((finding) => (
              <Stack component="li" key={finding.signal} spacing={0.5} data-testid={`lead-quality-finding-${finding.signal}`}>
                <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {t(keyOr(CRM_FINDING_SIGNAL_KEY, finding.signal, 'crm.leadQualityTab.signalProfile'))}
                  </Typography>
                  <Chip size="small" color={CRM_FINDING_STATUS_TONE[finding.status] ?? 'default'} label={t(keyOr(CRM_FINDING_STATUS_KEY, finding.status, 'crm.leadQualityTab.findingNotFound'))} />
                  <Chip size="small" variant="outlined" label={t(keyOr(CRM_FINDING_KIND_KEY, finding.kind, 'crm.leadQualityTab.kindInference'))} />
                </Stack>
                <Typography variant="body2">{finding.summary}</Typography>
                {finding.source_urls.length > 0 && (
                  <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                    {finding.source_urls.map((url) => (
                      <ExternalLink key={url} href={url} />
                    ))}
                  </Stack>
                )}
              </Stack>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
