import { useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Dialog, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { AUDIENCE_PATHS } from '../../../audiences-page/paths';
import { recipientFilterLabel } from '../../labels';
import { CREATE_AUDIENCE_FROM_CAMPAIGN, type CampaignRecipientFilter, type CampaignRow } from '../../queries';
import SaveAudienceForm from '../save-audience-form';

interface Props {
  campaign: CampaignRow;
  which: CampaignRecipientFilter;
  onClose: () => void;
}

/** A fixed audience out of a campaign's people: whoever opened, clicked, or did not. Opens on the new list. */
export default function SaveAudienceDialog({ campaign, which, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [create, { loading, error }] = useMutation<{ createAudienceFromCampaign: { id: string; name: string } }>(CREATE_AUDIENCE_FROM_CAMPAIGN);
  const people = recipientFilterLabel(t, which);

  const submit = async ({ name }: { name: string }) => {
    const result = await create({ variables: { channel: campaign.channel, id: campaign.id, which, name } }).catch(() => null);
    const list = result?.data?.createAudienceFromCampaign;
    if (!list) return;
    notifySuccess(t('marketing.audiences.saved', { vars: { name: list.name } }));
    navigate(AUDIENCE_PATHS.list(list.id));
  };

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={loading ? undefined : onClose} aria-labelledby="save-audience-title">
      <DialogTitle id="save-audience-title">{t('marketing.campaigns.saveAudience.title')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('marketing.campaigns.saveAudience.text', { vars: { people, name: campaign.name } })}</DialogContentText>
        <SaveAudienceForm
          defaultName={`${campaign.name}: ${people}`}
          busy={loading}
          errorMessage={error ? parseApiError(error, t('marketing.audiences.saveFailed')) : null}
          onCancel={onClose}
          onSubmit={submit}
        />
      </DialogContent>
    </Dialog>
  );
}
