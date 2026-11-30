import { Alert, Stack, TextField } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { useCopyLink } from './useCopyLink';

interface Props {
  /** The rendered file kept on the server; null while it is not. */
  downloadUrl: string | null;
  /** Why the file was not kept on the server. */
  storeError: string | null;
}

/**
 * Where a rendered reel is kept: its download link on the server, to copy and
 * share — or, when the server did not keep it, why, with the file still there
 * to save from the dialog.
 */
export default function ExportStoredLink({ downloadUrl, storeError }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = useCopyLink();
  if (storeError) {
    return (
      <Alert severity="warning" data-testid="reel-export-store-error">
        {t('ai.reels.export.storeFailed', { vars: { reason: storeError } })}
      </Alert>
    );
  }
  if (!downloadUrl) return null;

  return (
    <Stack spacing={1} data-testid="reel-export-stored">
      <TextField
        label={t('ai.reels.export.downloadLink')}
        value={downloadUrl}
        size="small"
        fullWidth
        helperText={t('ai.reels.export.storedHint')}
        slotProps={{ input: { readOnly: true }, htmlInput: { 'data-testid': 'reel-export-link' } }}
      />
      <Stack direction="row">
        <DuncitButton size="small" startIcon={<ContentCopyIcon />} onClick={() => copy(downloadUrl)} data-testid="reel-export-copy-link">
          {t('ai.reels.export.copyLink')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
