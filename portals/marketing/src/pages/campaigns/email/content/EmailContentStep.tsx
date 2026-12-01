import { useState } from 'react';
import type { Control } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import ForwardToInboxIcon from '@mui/icons-material/ForwardToInbox';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { PREHEADER_MAX, SUBJECT_MAX, type BodyField, type EmailCampaignValues } from '../email-campaign-form/email-campaign.types';
import BodyEditor from './BodyEditor';
import EmailPreviewPanel from './EmailPreviewPanel';
import SendTestDialog from './SendTestDialog';
import TrackingNote from './TrackingNote';
import { useEmailPreview } from './useEmailPreview';
import VariablesPicker from './VariablesPicker';

interface Props {
  control: Control<EmailCampaignValues>;
  onVerify: (field: BodyField) => void;
}

/** What the email says, with what it looks like beside it. */
export default function EmailContentStep({ control, onVerify }: Readonly<Props>) {
  const { t } = useTranslation();
  const preview = useEmailPreview(control);
  const [testing, setTesting] = useState(false);

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 6 }}>
        <SectionCard
          title={t('marketing.campaigns.email.content')}
          action={
            <DuncitButton size="small" variant="outlined" startIcon={<ForwardToInboxIcon />} disabled={!preview.input.body.trim()} onClick={() => setTesting(true)}>
              {t('marketing.campaigns.test.open')}
            </DuncitButton>
          }
        >
          <Stack spacing={2}>
            <RhfTextField
              control={control}
              name="subject"
              required
              label={t('marketing.campaigns.email.subject')}
              hint={t('marketing.campaigns.email.subjectHint')}
              slotProps={{ htmlInput: { maxLength: SUBJECT_MAX } }}
            />
            <RhfTextField
              control={control}
              name="preheader"
              label={t('marketing.campaigns.email.preheader')}
              hint={t('marketing.campaigns.email.preheaderHint')}
              slotProps={{ htmlInput: { maxLength: PREHEADER_MAX } }}
            />
            <RhfTextField control={control} name="reply_to" type="email" label={t('marketing.campaigns.email.replyTo')} hint={t('marketing.campaigns.email.replyToHint')} />
            <BodyEditor control={control} onVerify={onVerify} />
            <VariablesPicker />
            <TrackingNote />
          </Stack>
        </SectionCard>
      </Grid>
      <Grid size={{ xs: 12, lg: 6 }}>
        <EmailPreviewPanel {...preview} />
      </Grid>
      {testing && <SendTestDialog input={preview.input} onClose={() => setTesting(false)} />}
    </Grid>
  );
}
