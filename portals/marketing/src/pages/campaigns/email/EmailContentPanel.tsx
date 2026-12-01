import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { InfoRow, QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { ContentPanelProps } from '../registry';
import CampaignHtmlFrame from '../shared/CampaignHtmlFrame';
import { bodyModeLabel } from './email-copy';
import { EMAIL_CAMPAIGN, PREVIEW_EMAIL_CAMPAIGN, type EmailCampaignContent, type EmailCampaignPreview, type EmailCampaignSource } from './queries';

const FACTS = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } } as const;

/** The email as it went out or, until it has, as it would be read. */
function EmailBody({ email }: Readonly<{ email: EmailCampaignContent }>) {
  const { t } = useTranslation();
  const { subject, preheader, reply_to, body_mode, body, html } = email;
  const preview = useQuery<{ previewEmailCampaign: EmailCampaignPreview }>(PREVIEW_EMAIL_CAMPAIGN, {
    variables: { input: { subject, preheader, reply_to, body_mode, body } },
    skip: Boolean(html) || !body,
    fetchPolicy: 'no-cache',
  });
  return (
    <>
      {preview.error && <Alert severity="error">{parseApiError(preview.error, t('marketing.campaigns.email.previewFailed'))}</Alert>}
      <CampaignHtmlFrame
        html={html || (preview.data?.previewEmailCampaign.html ?? '')}
        title={t('marketing.campaigns.email.theEmail')}
        placeholder={t('marketing.campaigns.email.notWritten')}
        minHeight={640}
      />
    </>
  );
}

/** What an email campaign said. */
export default function EmailContentPanel({ campaignId }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ campaignDetail: EmailCampaignSource }>(EMAIL_CAMPAIGN, {
    variables: { id: campaignId },
    fetchPolicy: 'no-cache',
  });
  const email = data?.campaignDetail.email;

  return (
    <QueryGuard loading={loading} error={error} errorText={error && parseApiError(error, t('marketing.campaigns.loadFailed'))} notFound={!email} notFoundText={t('marketing.campaigns.email.notWritten')}>
      {() =>
        email && (
          <Stack spacing={2}>
            <SectionCard title={t('marketing.campaigns.email.content')}>
              <Box sx={FACTS}>
                <InfoRow label={t('marketing.campaigns.email.subject')} value={email.subject || EM_DASH} />
                <InfoRow label={t('marketing.campaigns.email.preheader')} value={email.preheader || EM_DASH} />
                <InfoRow label={t('marketing.campaigns.email.replyTo')} value={email.reply_to || EM_DASH} />
                <InfoRow label={t('marketing.campaigns.email.writtenAs')} value={bodyModeLabel(t, email.body_mode)} />
              </Box>
            </SectionCard>
            <EmailBody email={email} />
          </Stack>
        )
      }
    </QueryGuard>
  );
}
