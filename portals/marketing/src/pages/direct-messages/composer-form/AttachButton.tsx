import { useRef, type ChangeEvent } from 'react';
import { Tooltip } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChatAttachmentRule } from '../queries';
import { acceptOf } from './attachments';

interface Props {
  rules: readonly SocialChatAttachmentRule[];
  disabled: boolean;
  onPick: (file: File) => Promise<void>;
}

/** Pick one file the network takes: a picture, a video, a sound or a document. */
export default function AttachButton({ rules, disabled, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const change = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Cleared, so picking the same file again is a change again.
    event.target.value = '';
    if (file) await onPick(file);
  };
  return (
    <>
      <input ref={input} type="file" hidden accept={acceptOf(rules)} onChange={change} data-testid="chat-file" />
      <Tooltip title={t('marketing.chats.attach')}>
        <span>
          <DuncitIconButton aria-label={t('marketing.chats.attach')} disabled={disabled || rules.length === 0} onClick={() => input.current?.click()} data-testid="chat-attach">
            <AttachFileIcon />
          </DuncitIconButton>
        </span>
      </Tooltip>
    </>
  );
}
