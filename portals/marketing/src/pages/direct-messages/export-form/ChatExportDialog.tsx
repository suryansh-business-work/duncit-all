import { useId, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { downloadTextFile, parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { periodInput } from '../period';
import { EXPORT_SOCIAL_CHATS, type SocialChatExport, type SocialChatScopeInput } from '../queries';
import ChatExportForm from './chat-export.form';
import type { ChatExportValues } from './chat-export.types';

interface Props {
  /** The chats in the file: one chat's, one network's, or every network's. */
  scope: SocialChatScopeInput;
  onClose: () => void;
}

/** Chats as a file on this computer. The server logs every export and refuses anyone who may not take one. */
export default function ChatExportDialog({ scope, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [run, { loading }] = useMutation<{ exportSocialChats: SocialChatExport }>(EXPORT_SOCIAL_CHATS);

  const submit = async (values: ChatExportValues) => {
    setError(null);
    try {
      const { data } = await run({ variables: { input: { ...scope, ...periodInput(values), format: values.format } } });
      const file = data?.exportSocialChats;
      if (!file) {
        setError(t('marketing.chats.exportEmpty'));
        return;
      }
      downloadTextFile(file.content, file.filename, file.mime_type);
      const vars = { messages: file.messages, conversations: file.conversations };
      notify(file.truncated ? t('marketing.chats.exportTruncated', { vars }) : t('marketing.chats.exported', { vars }), file.truncated ? 'warning' : 'success');
      onClose();
    } catch (err) {
      setError(parseApiError(err));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="chat-export-dialog">
      <DialogTitle id={titleId}>{t('marketing.chats.exportTitle')}</DialogTitle>
      <DialogContent>
        <ChatExportForm busy={loading} serverError={error} onSubmit={submit} onCancel={onClose} />
      </DialogContent>
    </Dialog>
  );
}
