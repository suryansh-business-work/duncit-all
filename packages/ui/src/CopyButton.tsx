import { Tooltip } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { DuncitIconButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';

export interface CopyButtonProps {
  text: string;
  /** Names what is copied — the tooltip AND the accessible name, e.g. "Copy the gateway URL". */
  label: string;
  /** The toast once it landed (the caller's own translated "Copied"). */
  doneMessage: string;
  /** The toast when the clipboard refused. */
  failedMessage: string;
  disabled?: boolean;
}

/**
 * Copies one value and says whether it landed — the clipboard can refuse, so
 * success is never assumed. Every string comes from the caller, which owns its
 * own localization namespace.
 */
export function CopyButton({ text, label, doneMessage, failedMessage, disabled }: Readonly<CopyButtonProps>) {
  const copy = async () => {
    if (await copyToClipboard(text)) notifySuccess(doneMessage);
    else notifyError(failedMessage);
  };
  return (
    <Tooltip title={label}>
      <span>
        <DuncitIconButton size="small" onClick={copy} disabled={disabled} aria-label={label}>
          <ContentCopyIcon fontSize="small" />
        </DuncitIconButton>
      </span>
    </Tooltip>
  );
}
