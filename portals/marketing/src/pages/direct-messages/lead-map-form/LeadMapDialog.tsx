import { useId } from 'react';
import { Dialog, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SocialConversation } from '../../inbox-page/dm.queries';
import { personOf } from '../copy';
import LeadMapForm from './lead-map.form';
import type { LeadMapInput } from './lead-map.types';

interface Props {
  conversation: SocialConversation;
  busy: boolean;
  onClose: () => void;
  /** True when the chat was mapped — only then does the dialog close. */
  onMap: (input: LeadMapInput) => Promise<boolean>;
}

/** Map a chat to the lead its person is. */
export default function LeadMapDialog({ conversation, busy, onClose, onMap }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { participant } = conversation;
  const submit = async (input: LeadMapInput) => {
    if (await onMap(input)) onClose();
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="lead-map-dialog">
      <DialogTitle id={titleId}>{t('marketing.chats.mapTitle', { vars: { person: personOf(participant, t) } })}</DialogTitle>
      <LeadMapForm conversationId={conversation.id} person={participant.profile_url || personOf(participant, t)} busy={busy} onCancel={onClose} onSubmit={submit} />
    </Dialog>
  );
}
