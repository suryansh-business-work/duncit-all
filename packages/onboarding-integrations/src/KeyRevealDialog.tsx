import { useState } from 'react';
import { Alert, Box, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';

import { useTranslation } from './i18n';

interface Props {
  /** The key or signing secret, shown this once. Null closes the dialog. */
  value: string | null;
  kind: 'key' | 'secret';
  onClose: () => void;
}

/**
 * Shows a new partner key or callback signing secret exactly once. The server
 * keeps only a hash (key) or a sealed copy (secret), so nobody can read it back.
 */
export default function KeyRevealDialog({ value, kind, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.keyReveal';
  const [copied, setCopied] = useState(false);
  const text = value ?? '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      notifyError(t('onboardingIntegrations.copyFailed'));
    }
  };

  const close = () => {
    setCopied(false);
    onClose();
  };

  return (
    <Dialog open={value !== null} onClose={close} aria-labelledby="oi-key-reveal-title" fullWidth maxWidth="sm">
      <DialogTitle id="oi-key-reveal-title">{t(kind === 'key' ? `${ns}.keyTitle` : `${ns}.secretTitle`)}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Alert severity="warning">{t(kind === 'key' ? `${ns}.keyWarning` : `${ns}.secretWarning`)}</Alert>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Box component="code" data-testid="oi-revealed-value" sx={{ flex: 1, p: 1.5, borderRadius: 1, bgcolor: 'action.hover', wordBreak: 'break-all', fontFamily: 'monospace' }}>
              {value}
            </Box>
            <DuncitIconButton aria-label={t(`${ns}.copyAria`)} onClick={copy} data-testid="oi-copy-value">
              <ContentCopyIcon />
            </DuncitIconButton>
          </Stack>
          <Typography variant="caption" role="status" sx={{ color: 'success.main', minHeight: '1.5em' }}>
            {copied ? t('onboardingIntegrations.copied') : ''}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton variant="contained" onClick={close} data-testid="oi-reveal-done">
          {t(`${ns}.done`)}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
