import type { ReactNode } from 'react';
import { Alert, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, LinearProgress, MenuItem, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { LEARNING_PORTAL_LOGGER } from '../../lib/learning';
import { portalMenuItems } from './portalMenuItems';
import ReorderList from './ReorderList';
import { UPLOADS_LOG_PAGE } from './uploadRules';
import { useReorderPlaylist } from './useReorderPlaylist';

interface Props {
  open: boolean;
  onClose: () => void;
  /** The console the table is filtered to, chosen to begin with. */
  initialPortal?: string | null;
  /** Called after the order is saved, so the table can reload. */
  onSaved: () => void;
}

/** Orders the videos of one playlist: pick a console and a playlist, move videos up or down, save. */
export default function ReorderDialog({ open, onClose, initialPortal, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const reorder = useReorderPlaylist(initialPortal ?? '', onSaved);
  const { portal, playlist, playlists, items, loading, error } = reorder;

  let body: ReactNode = <DialogContentText>{t('learning.uploads.reorderEmpty')}</DialogContentText>;
  if (error) {
    body = (
      <Alert severity="error" action={<DuncitButton size="small" color="inherit" onClick={() => fireAndForget(reorder.reload(), LEARNING_PORTAL_LOGGER, UPLOADS_LOG_PAGE, 'reorderReload')}>{t('learning.uploads.retry')}</DuncitButton>}>
        {t('learning.uploads.reorderFailedLoad')}
      </Alert>
    );
  } else if (portal && loading && playlists.length === 0) {
    body = <LinearProgress role="status" aria-label={t('learning.uploads.reorderLoading')} />;
  } else if (portal && playlists.length === 0) {
    body = <DialogContentText>{t('learning.uploads.reorderNoPlaylists')}</DialogContentText>;
  } else if (reorder.truncated) {
    body = <Alert severity="warning">{t('learning.uploads.reorderTooMany', { vars: { max: reorder.maxVideos } })}</Alert>;
  } else if (playlist) {
    body = <ReorderList items={items} onMove={reorder.move} />;
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" scroll="paper" aria-labelledby="learning-reorder-title">
      <DialogTitle id="learning-reorder-title">{t('learning.uploads.reorderTitle')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <DialogContentText>{t('learning.uploads.reorderSubtitle')}</DialogContentText>
          <TextField select size="small" label={t('learning.uploads.reorderPortal')} value={portal} onChange={(event) => reorder.choosePortal(event.target.value)}>
            {portalMenuItems(t)}
          </TextField>
          <TextField
            select
            size="small"
            label={t('learning.uploads.reorderPlaylist')}
            value={playlist}
            disabled={playlists.length === 0}
            onChange={(event) => reorder.choosePlaylist(event.target.value)}
          >
            {playlists.map((name) => (
              <MenuItem key={name} value={name}>
                {name}
              </MenuItem>
            ))}
          </TextField>
          {body}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton variant="text" onClick={onClose} disabled={reorder.saving}>
          {t('learning.uploads.close')}
        </DuncitButton>
        <DuncitButton
          variant="contained"
          disabled={!reorder.canSave}
          loading={reorder.saving}
          onClick={() => {
            fireAndForget(
              reorder.save().then((saved) => saved && onClose()),
              LEARNING_PORTAL_LOGGER,
              UPLOADS_LOG_PAGE,
              'reorderSave',
            );
          }}
        >
          {t('learning.uploads.saveOrder')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
