import { useMutation, useQuery } from '@apollo/client/react';
import { Dialog, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { CAMPAIGN_SETTINGS, type CampaignSettings } from '../../settings/queries';
import { useCampaignNumbers } from '../../rates';
import { SEND_EMAIL_CAMPAIGN_TEST, type EmailPreviewInput } from '../queries';
import TestEmailForm from '../test-email-form';

interface Props {
  input: EmailPreviewInput;
  onClose: () => void;
}

/** Sends what is written to whoever wants to see it first. Nothing is tracked and the campaign is not started. */
export default function SendTestDialog({ input, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const settings = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS);
  const [send, { loading, error }] = useMutation<{ sendEmailCampaignTest: number }>(SEND_EMAIL_CAMPAIGN_TEST);

  const submit = async (to: string[]) => {
    const result = await send({ variables: { input, to } }).catch(() => null);
    const sent = result?.data?.sendEmailCampaignTest;
    if (!sent) return;
    notifySuccess(t('marketing.campaigns.test.sent', { count: sent, vars: { n: numbers.count(sent) } }));
    onClose();
  };

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={loading ? undefined : onClose} aria-labelledby="send-test-title">
      <DialogTitle id="send-test-title">{t('marketing.campaigns.test.title')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('marketing.campaigns.test.text')}</DialogContentText>
        {/* Opened on the addresses the settings keep, once they are known. */}
        <TestEmailForm
          key={settings.data ? 'ready' : 'waiting'}
          defaultTo={settings.data?.campaignSettings.email_test_to ?? []}
          busy={loading}
          errorMessage={error ? parseApiError(error, t('marketing.campaigns.test.failed')) : null}
          onCancel={onClose}
          onSubmit={submit}
        />
      </DialogContent>
    </Dialog>
  );
}
