import { useId, useState } from 'react';
import { Alert, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, FormHelperText, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { isOut, isPlanned, type PlannerPost } from '../planner';

interface Props {
  posts: readonly PlannerPost[];
  /** Deleting from the networks is a manager's; anyone else is told so. */
  mayDeleteFromNetworks: boolean;
  onCancel: () => void;
  onDelete: (fromNetworks: boolean) => Promise<unknown>;
}

/**
 * Confirms a delete of one or several posts and says what it reaches. Posts go
 * from Duncit; taking those already out down from their networks as well is a
 * choice made here each time, never the default.
 */
export default function BulkDeleteDialog({ posts, mayDeleteFromNetworks, onCancel, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const hintId = useId();
  const [fromNetworks, setFromNetworks] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = posts.length;
  const networkOnly = posts.filter((post) => !isPlanned(post)).length;
  const anyOut = posts.some(isOut);
  // Nothing of it is in Duncit: without the networks there is nothing to delete.
  const pointless = networkOnly === count && !fromNetworks;

  const confirm = async () => {
    setBusy(true);
    await onDelete(fromNetworks);
    setBusy(false);
  };

  return (
    <Dialog open onClose={busy ? undefined : onCancel} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{t('marketing.planner.deleteTitle', { count })}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <Typography variant="body2">{t('marketing.planner.deleteBody')}</Typography>
          {anyOut && mayDeleteFromNetworks && (
            <Stack>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={fromNetworks}
                    onChange={(event) => setFromNetworks(event.target.checked)}
                    slotProps={{ input: { 'aria-describedby': hintId } }}
                  />
                }
                label={t('marketing.planner.deleteFromNetworks')}
              />
              <FormHelperText id={hintId}>{t('marketing.planner.deleteFromNetworksHint')}</FormHelperText>
            </Stack>
          )}
          {anyOut && !mayDeleteFromNetworks && <Alert severity="info">{t('marketing.planner.deleteManagersOnly')}</Alert>}
          {networkOnly > 0 && !fromNetworks && <Alert severity="warning">{t('marketing.planner.deleteNetworkOnly', { count: networkOnly })}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton color="error" variant="contained" onClick={confirm} loading={busy} disabled={pointless} data-testid="planner-delete-confirm">
          {t('shell.common.delete')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
