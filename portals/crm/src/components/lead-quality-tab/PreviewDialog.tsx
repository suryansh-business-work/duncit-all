import { useEffect, useRef, useState } from 'react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Switch } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { LeadQualityPreview } from '../../api/leadQuality.gql';
import type { LeadQualityActions } from './useLeadQualityActions';
import PreviewResult from './PreviewResult';

interface Props {
  actions: LeadQualityActions;
  onClose: () => void;
}

/**
 * Preview score changes: what a recheck would do, worked out by the server
 * exactly as the real one but never saved. The two switches re-run it with
 * the external checks and with the draft scoring model.
 */
export default function PreviewDialog({ actions, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [external, setExternal] = useState(false);
  const [useDraft, setUseDraft] = useState(false);
  const [result, setResult] = useState<LeadQualityPreview | null>(null);
  /** Why the last preview failed (the API's words); translated when shown. */
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // The hook hands out a new `preview` every render; the request depends only on the two switches.
  const previewRef = useRef(actions.preview);
  useEffect(() => {
    previewRef.current = actions.preview;
  });

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    const load = async () => {
      try {
        const next = await previewRef.current({ external, use_draft: useDraft });
        if (live) setResult(next);
      } catch (err) {
        if (live) setError(parseApiError(err));
      } finally {
        if (live) setLoading(false);
      }
    };
    fireAndForget(load(), logs.portal.crm, 'LeadQualityTab', 'preview');
    return () => {
      live = false;
    };
  }, [external, useDraft]);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="lead-quality-preview-title">
      <DialogTitle id="lead-quality-preview-title">{t('crm.leadQualityTab.previewTitle')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1} sx={{ mb: 2 }}>
          <FormControlLabel
            control={<Switch checked={external} onChange={(e) => setExternal(e.target.checked)} disabled={loading} />}
            label={t('crm.leadQualityTab.previewExternal')}
          />
          <FormControlLabel
            control={<Switch checked={useDraft} onChange={(e) => setUseDraft(e.target.checked)} disabled={loading} />}
            label={t('crm.leadQualityTab.previewDraft')}
          />
        </Stack>
        {loading && <Loader label={t('crm.leadQualityTab.loading')} />}
        {!loading && error !== null && (
          <Alert severity="error" data-testid="lead-quality-preview-error">
            {t('crm.leadQualityTab.previewFailed', { vars: { reason: error } })}
          </Alert>
        )}
        {!loading && error === null && result && <PreviewResult preview={result} />}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} data-testid="lead-quality-preview-close">
          {t('crm.leadQualityTab.previewClose')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
