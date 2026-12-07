import type { ReactNode } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { durationText, responseStatusLabel } from '../labels';
import type { ExternalSurveyResponseDetail } from '../queries';

const K = 'externalSurveys.responses';

function Row({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <Box component="div" sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 1 }}>
      <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, wordBreak: 'break-word' }}>
        {children}
      </Typography>
    </Box>
  );
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Stack spacing={1} component="section">
      <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

const dateText = (value: string | null | undefined) => (value ? formatDateTime(value) : '—');

/** The body of the response drawer. */
export default function ResponseDetails({ response }: Readonly<{ response: ExternalSurveyResponseDetail }>) {
  const { t } = useTranslation();
  const { tracking } = response;
  const trackingRows = [
    ['utmSource', tracking.utm_source],
    ['utmMedium', tracking.utm_medium],
    ['utmCampaign', tracking.utm_campaign],
    ['utmContent', tracking.utm_content],
    ['referrer', tracking.referrer],
    ['device', tracking.device],
    ['locale', tracking.locale],
  ] as const;

  return (
    <Stack spacing={2.5} data-testid="response-details">
      <Section title={t(`${K}.summary`)}>
        <Box component="dl" sx={{ m: 0, display: 'grid', gap: 0.75 }}>
          <Row label={t('shell.common.status')}>{responseStatusLabel(t, response.status)}</Row>
          <Row label={t(`${K}.progress`)}>{t(`${K}.progressValue`, { vars: { pct: response.progress, answered: response.answered_count, total: response.question_count } })}</Row>
          <Row label={t('shell.common.name')}>{response.name || '—'}</Row>
          <Row label={t('shell.common.email')}>{response.email || '—'}</Row>
          {response.mode === 'AUTH' && (
            <Row label={t('externalSurveys.common.verified')}>
              {response.email_verified ? t('externalSurveys.common.verified') : t('externalSurveys.common.notVerified')}
            </Row>
          )}
          <Row label={t(`${K}.started`)}>{dateText(response.started_at ?? response.created_at)}</Row>
          <Row label={t('externalSurveys.common.completedAt')}>{dateText(response.completed_at)}</Row>
          <Row label={t(`${K}.duration`)}>{durationText(t, response.duration_seconds)}</Row>
        </Box>
      </Section>
      <Section title={t(`${K}.matches`)}>
        {response.matched_leads.length === 0 && !response.matched_user_id && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {response.email_verified ? t(`${K}.noMatches`) : t(`${K}.matchesNeedVerified`)}
          </Typography>
        )}
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {response.matched_leads.map((lead) => (
            <Chip key={`${lead.entity_type}-${lead.lead_id}`} size="small" label={`${t(`${K}.leadType.${lead.entity_type}`)} · ${lead.name}`} />
          ))}
          {response.matched_user_id && <Chip size="small" color="primary" variant="outlined" label={t(`${K}.matchedUser`, { vars: { id: response.matched_user_id } })} />}
        </Stack>
      </Section>
      <Section title={t(`${K}.tracking`)}>
        <Box component="dl" sx={{ m: 0, display: 'grid', gap: 0.75 }}>
          {trackingRows.map(([key, value]) => (
            <Row key={key} label={t(`${K}.trackingField.${key}`)}>
              {value || '—'}
            </Row>
          ))}
        </Box>
      </Section>
      <Section title={t('externalSurveys.common.answers')}>
        <Stack component="ol" spacing={1.5} sx={{ m: 0, pl: 2.5 }}>
          {response.items
            .filter((item) => item.type !== 'SECTION')
            .map((item) => (
              <Box component="li" key={item.qid}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {item.title}
                </Typography>
                <Typography variant="body2" sx={{ color: item.answer ? 'text.primary' : 'text.secondary', whiteSpace: 'pre-line' }}>
                  {item.answer || t('externalSurveys.common.notAnswered')}
                </Typography>
              </Box>
            ))}
        </Stack>
      </Section>
    </Stack>
  );
}
