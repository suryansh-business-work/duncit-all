import { useState } from 'react';
import SendToMobileIcon from '@mui/icons-material/SendToMobile';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { WhatsappMessageInput } from '../queries';
import { toMessageInput, type WhatsappCampaignValues } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import SendTestDialog from './SendTestDialog';
import type { MessageRules } from './useAisensy';

interface Props {
  values: WhatsappCampaignValues;
  rules: MessageRules;
  /** Whether the message can be sent; what is missing is said on it. */
  onVerify: () => Promise<boolean>;
}

/** The message as it is written, to one number, before it goes to anybody else. It has to be right first: a test is paid for too. */
export default function SendTest({ values, rules, onVerify }: Readonly<Props>) {
  const { t } = useTranslation();
  const [message, setMessage] = useState<WhatsappMessageInput | null>(null);
  const open = async () => {
    if (await onVerify()) setMessage(toMessageInput(values, rules));
  };

  return (
    <>
      <DuncitButton variant="outlined" startIcon={<SendToMobileIcon />} onClick={open} sx={{ alignSelf: 'flex-start' }}>
        {t('marketing.campaigns.test.open')}
      </DuncitButton>
      {message && <SendTestDialog message={message} onClose={() => setMessage(null)} />}
    </>
  );
}
