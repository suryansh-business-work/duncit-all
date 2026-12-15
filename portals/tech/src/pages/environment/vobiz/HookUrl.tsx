import { InputAdornment, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { CopyButton } from '@duncit/ui';

interface Props {
  /** What the field holds, e.g. "Answer URL (POST)". */
  label: string;
  url: string;
  /** Names the copy button for a screen reader, e.g. "Copy the Answer URL of duncit-crm". */
  copyLabel: string;
  helperText?: string;
}

/** One URL to paste into Vobiz: read-only, with a copy button. Empty shows that there is none yet. */
export default function HookUrl({ label, url, copyLabel, helperText }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TextField
      label={label}
      value={url || t('tech.environment.vobiz.noUrl')}
      helperText={helperText}
      fullWidth
      size="small"
      slotProps={{
        input: {
          readOnly: true,
          endAdornment: (
            <InputAdornment position="end">
              <CopyButton
                text={url}
                label={copyLabel}
                disabled={!url}
                doneMessage={t('tech.environment.vobiz.copied')}
                failedMessage={t('tech.environment.vobiz.copyFailed')}
              />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
