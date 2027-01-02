import { useState } from 'react';
import { Alert, Box } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { DuncitButton } from '@duncit/buttons';
import { downloadBase64File } from '@duncit/utils';

export interface PayoutStatementFile {
  content_base64: string;
  filename: string;
  mime: string;
}

export interface PayoutStatementButtonProps {
  label: string;
  failedLabel: string;
  /** Runs the surface's `myPayoutStatementFile` query for this entry. */
  fetchFile: () => Promise<PayoutStatementFile | null | undefined>;
  /** The surface logs it (its own logger). */
  onError: (error: unknown) => void;
  testId: string;
}

/** Downloads the payout statement behind one earning, saying so when it cannot. */
export function PayoutStatementButton({ label, failedLabel, fetchFile, onError, testId }: Readonly<PayoutStatementButtonProps>) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const download = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const file = await fetchFile();
      if (!file) throw new Error('no file returned');
      downloadBase64File(file.content_base64, file.filename, file.mime);
    } catch (error) {
      onError(error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ mt: 0.5 }}>
      <DuncitButton
        size="small"
        variant="text"
        startIcon={<DownloadIcon />}
        disabled={busy}
        onClick={() => {
          download().catch(() => undefined);
        }}
        data-testid={testId}
      >
        {label}
      </DuncitButton>
      {failed ? (
        <Alert severity="error" data-testid={`${testId}-error`}>
          {failedLabel}
        </Alert>
      ) : null}
    </Box>
  );
}
