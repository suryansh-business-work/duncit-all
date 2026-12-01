import { useId, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { nameOf } from '../copy';
import { RECORD_SOCIAL_FOLLOWER_MESSAGE, SEND_SOCIAL_FOLLOWER_MESSAGE, type SocialFollower } from '../queries';
import FollowerMessageForm from './follower-message.form';
import type { FollowerMessageFormProps } from './follower-message.types';

interface Props {
  follower: SocialFollower;
  onClose: () => void;
  /** It went, or was recorded: the list and its counts have changed. */
  onSent: () => void;
}

interface Sent {
  message: { id: string };
}

/** A message to one follower. The server's refusal stays in the dialog, so nothing typed is lost. */
export default function MessageDialog({ follower, onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [sendMut, sendState] = useMutation<{ sendSocialFollowerMessage: Sent | null }>(SEND_SOCIAL_FOLLOWER_MESSAGE);
  const [recordMut, recordState] = useMutation<{ recordSocialFollowerMessage: Sent | null }>(RECORD_SOCIAL_FOLLOWER_MESSAGE);
  const byHand = follower.reach === 'BY_HAND';

  const submit: FollowerMessageFormProps['onSubmit'] = async (values) => {
    setError(null);
    const variables = { input: { follower_id: follower.id, ...values } };
    try {
      const sent = byHand
        ? (await recordMut({ variables })).data?.recordSocialFollowerMessage
        : (await sendMut({ variables })).data?.sendSocialFollowerMessage;
      if (!sent) {
        setError(t('marketing.followers.unconfirmed'));
        return false;
      }
      notify(t(byHand ? 'marketing.followers.recorded' : 'marketing.followers.sent'), 'success');
      onSent();
      onClose();
      return true;
    } catch (error_) {
      setError(parseApiError(error_));
      return false;
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="follower-message-dialog">
      <DialogTitle id={titleId}>{t('marketing.followers.messageTitle', { vars: { name: nameOf(follower, t) } })}</DialogTitle>
      <DialogContent>
        <FollowerMessageForm follower={follower} busy={sendState.loading || recordState.loading} serverError={error} onSubmit={submit} onCancel={onClose} />
      </DialogContent>
    </Dialog>
  );
}
