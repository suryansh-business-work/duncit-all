import { useId, type ReactNode } from 'react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChannel } from '../../../channels';
import type { CampaignPostValues } from '../post-values';

/** What every place a post can be started from is given. */
export interface SourceProps {
  channel: SocialChannel;
  onClose: () => void;
  onPick: (post: CampaignPostValues) => void;
}

interface Props {
  title: string;
  /** What is taken over, and what is not. */
  text: string;
  busy: boolean;
  /** What went wrong, in words. */
  error: string | null;
  onClose: () => void;
  children: ReactNode;
}

/** Somewhere to start a post from: a list to pick one thing of. */
export default function SourceDialog({ title, text, busy, error, onClose, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {text}
          </Typography>
          {busy && <LinearProgress aria-label={title} />}
          {error && <Alert severity="error">{error}</Alert>}
          {children}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
