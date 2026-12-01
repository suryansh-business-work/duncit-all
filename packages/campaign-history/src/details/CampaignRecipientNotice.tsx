import { Alert } from '@mui/material';
import { campaignNotice, type CampaignRecipientLike } from '@duncit/utils';
import { useTranslation } from '../i18n';

/** Why a campaign did not reach somebody, or that it has not yet; nothing once it was sent. */
export function CampaignRecipientNotice({ recipient }: Readonly<{ recipient: CampaignRecipientLike }>) {
  const { t } = useTranslation();
  const notice = campaignNotice(recipient, t);
  return (
    notice && (
      <Alert severity={notice.tone} data-testid="campaign-notice">
        {notice.text}
      </Alert>
    )
  );
}
