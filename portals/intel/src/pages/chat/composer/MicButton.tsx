import { IconButton, Tooltip } from '@mui/material';
import MicIcon from '@mui/icons-material/Mic';
import { useTranslation } from '@duncit/app-settings';
import { notifyError } from '@duncit/dialogs';
import type { DictationRefusal } from '@duncit/ui';
import { useAiSwitchedOff } from '@duncit/user-context';
import { aiSwitchedOffNotice, raiseAiLimit } from '@duncit/utils';

const REFUSAL_KEYS: Record<DictationRefusal, string> = { UNSUPPORTED: 'intel.composer.micUnsupported', PERMISSION: 'intel.composer.micDenied' };

/**
 * Speak a question: opens the recording bar in place of the box. The words are
 * read on the server, so every browser behaves the same and Hindi/Hinglish work too.
 */
export default function MicButton({ onStart, disabled }: Readonly<{ onStart: () => Promise<DictationRefusal | null>; disabled?: boolean }>) {
  const { t } = useTranslation();
  const off = useAiSwitchedOff();

  const start = async () => {
    if (off) {
      raiseAiLimit(aiSwitchedOffNotice());
      return;
    }
    const refused = await onStart();
    if (refused) notifyError(t(REFUSAL_KEYS[refused]));
  };

  const label = t('intel.composer.mic');
  return (
    <Tooltip title={label}>
      <span>
        <IconButton
          aria-label={label}
          // Not `disabled`: it stays in the tab order, and pressing it explains.
          aria-disabled={off || undefined}
          disabled={disabled}
          onClick={() => {
            start().catch(() => undefined);
          }}
          size="small"
          sx={off ? { color: 'action.disabled' } : undefined}
        >
          <MicIcon fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  );
}
