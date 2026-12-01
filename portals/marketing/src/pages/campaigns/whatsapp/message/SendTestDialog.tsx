import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogContentText, DialogTitle, FormControlLabel, Switch } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import type { CampaignContact } from '../../queries';
import TestCost from '../cost/TestCost';
import { SEND_WHATSAPP_CAMPAIGN_TEST, type WhatsappMessageInput } from '../queries';
import TestWhatsappForm, { addressOf, testValuesFor } from '../test-whatsapp-form';
import { hasFallback } from './variables';

const TITLE_ID = 'send-whatsapp-test-title';

interface Props {
  /** The message as it would be sent. */
  message: WhatsappMessageInput;
  onClose: () => void;
}

/** Sends what is written to one number. It is a real message and costs what one costs, so both are said first. */
export default function SendTestDialog({ message, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const [asUnnamed, setAsUnnamed] = useState(false);
  const [send, { loading, error }] = useMutation<{ sendWhatsappCampaignTest: boolean }>(SEND_WHATSAPP_CAMPAIGN_TEST);

  const submit = async (to: CampaignContact) => {
    const result = await send({ variables: { input: { ...message, to, ...(asUnnamed && { as_unnamed: true }) } } }).catch(() => null);
    if (!result?.data?.sendWhatsappCampaignTest) return;
    notifySuccess(t('marketing.campaigns.whatsapp.test.sent', { vars: { number: `+${addressOf(to)}` } }));
    onClose();
  };

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={loading ? undefined : onClose} aria-labelledby={TITLE_ID}>
      <DialogTitle id={TITLE_ID}>{t('marketing.campaigns.test.title')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('marketing.campaigns.test.text')}</DialogContentText>
        <TestCost campaignName={message.wa_campaign_name} />
        {message.template_params.some(hasFallback) && (
          <FormControlLabel
            control={<Switch size="small" checked={asUnnamed} disabled={loading} onChange={(event) => setAsUnnamed(event.target.checked)} />}
            label={t('marketing.campaigns.whatsapp.test.asUnnamed')}
          />
        )}
        <TestWhatsappForm
          defaultValues={testValuesFor(user)}
          busy={loading}
          errorMessage={error ? parseApiError(error, t('marketing.campaigns.test.failed')) : null}
          onCancel={onClose}
          onSubmit={submit}
        />
      </DialogContent>
    </Dialog>
  );
}
