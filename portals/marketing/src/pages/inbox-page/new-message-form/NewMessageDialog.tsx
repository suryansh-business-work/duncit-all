import { useId, useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { firstGraphQLError, parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { SEND_NEW_SOCIAL_MESSAGE, type SocialConversationThread } from '../dm.queries';
import type { InboxAccount } from '../queries';
import NewMessageForm from './new-message.form';
import { messagingAccounts, type NewMessageFormProps, type NewMessageFormValues, type StrangerPage } from './new-message.types';

interface Props {
  /** Every connected account; only those that can message are offered. */
  accounts: readonly InboxAccount[];
  onClose: () => void;
  /** The conversation the message went into, to open it. */
  onSent: (conversationId: string) => void;
}

/** The page the server named for someone who never wrote (NO_CONVERSATION), or null when it named none. */
function strangerPageOf(err: unknown, { account_id, recipient }: NewMessageFormValues): StrangerPage | null {
  const url = firstGraphQLError(err)?.extensions?.profile_url;
  return typeof url === 'string' && url !== '' ? { account_id, recipient, url } : null;
}

/** New message in a dialog. The server's refusal (no conversation, window closed, no permission) stays in the dialog to fix and retry. */
export default function NewMessageDialog({ accounts, onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const senders = useMemo(() => messagingAccounts(accounts), [accounts]);
  const [error, setError] = useState<string | null>(null);
  const [stranger, setStranger] = useState<StrangerPage | null>(null);
  const [send, { loading }] = useMutation<{ sendNewSocialMessage: SocialConversationThread }>(SEND_NEW_SOCIAL_MESSAGE);

  const submit: NewMessageFormProps['onSubmit'] = async (input) => {
    setError(null);
    setStranger(null);
    try {
      const { data } = await send({ variables: { input } });
      const thread = data?.sendNewSocialMessage;
      if (!thread) {
        setError(t('marketing.inbox.newMessageUnconfirmed'));
        return false;
      }
      notify(t('marketing.inbox.dmSent'), 'success');
      onSent(thread.conversation.id);
      return true;
    } catch (err) {
      setError(parseApiError(err));
      setStranger(strangerPageOf(err, input));
      return false;
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="new-message-dialog">
      <DialogTitle id={titleId}>{t('marketing.inbox.newMessageTitle')}</DialogTitle>
      <DialogContent>
        <NewMessageForm accounts={senders} busy={loading} serverError={error} strangerPage={stranger} onSubmit={submit} onCancel={onClose} />
      </DialogContent>
    </Dialog>
  );
}
