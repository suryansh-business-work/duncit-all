import { useMutation } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import SendToMobileIcon from '@mui/icons-material/SendToMobile';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { SEND_APP_CAMPAIGN_TEST, type NotificationContent } from '../queries';
import { toNotification } from './notification-campaign-form/notification-campaign.types';

interface Props {
  content: NotificationContent;
  /** Whether what is written can be sent; what cannot is said on its field. */
  onCheck: () => Promise<boolean>;
}

/** Sends what is written to whoever is writing it, and to nobody else. Nothing is tracked and the campaign is not started. */
export default function SendTest({ content, onCheck }: Readonly<Props>) {
  const { t } = useTranslation();
  const [send, { error }] = useMutation<{ sendAppCampaignTest: boolean }>(SEND_APP_CAMPAIGN_TEST);

  const run = async () => {
    if (!(await onCheck())) return;
    const result = await send({ variables: { input: toNotification(content) } }).catch(() => null);
    if (result?.data?.sendAppCampaignTest) notifySuccess(t('marketing.campaigns.notification.testSent'));
  };

  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <DuncitButton variant="outlined" startIcon={<SendToMobileIcon />} onClick={run}>
        {t('marketing.campaigns.notification.test')}
      </DuncitButton>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.campaigns.notification.testText')}
      </Typography>
      {error && <Alert severity="error">{parseApiError(error, t('marketing.campaigns.test.failed'))}</Alert>}
    </Stack>
  );
}
