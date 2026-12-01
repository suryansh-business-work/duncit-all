import { useState } from 'react';
import { notify } from '@duncit/dialogs';
import { useImagekitDirectUpload } from '@duncit/media-picker';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChatAttachmentInput, SocialChatAttachmentRule } from '../queries';
import { megabytes, ruleFor } from './attachments';

/** Where a chat's files are filed. */
const FOLDER = '/marketing/chats';

/** Take a picked file the network allows, upload it, and hand back what the message carries; a refusal is said here. */
export function useAttachment(rules: readonly SocialChatAttachmentRule[], onReady: (attachment: SocialChatAttachmentInput) => void) {
  const { t } = useTranslation();
  const { upload, uploading } = useImagekitDirectUpload();
  const [progress, setProgress] = useState(0);

  const pick = async (file: File) => {
    const rule = ruleFor(file, rules);
    if (!rule) {
      notify(t('marketing.chats.fileRefused', { vars: { name: file.name } }), 'error');
      return;
    }
    if (file.size > rule.max_bytes) {
      notify(t('marketing.chats.fileTooBig', { vars: { name: file.name, max: megabytes(rule.max_bytes) } }), 'error');
      return;
    }
    setProgress(0);
    try {
      const url = await upload(file, FOLDER, setProgress);
      onReady({ kind: rule.kind, url, name: file.name });
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return { pick, uploading, progress };
}
