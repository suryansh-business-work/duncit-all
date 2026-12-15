import { useState } from 'react';
import { useLazyQuery } from '@apollo/client/react';
import { Alert, Box, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography, type Theme } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { CALL_WORKFLOW_DATA_SOURCE_KEYS } from '@duncit/forms/schemas';
import { CRM_CALL_WORKFLOW_PREVIEW, type PreviewLead } from '../../../api/callWorkflow.gql';
import LeadPicker from './LeadPicker';

/** A source's JSON value, indented for reading; text that is not JSON is shown as it came. */
export function prettyJson(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

/** The theme's monospace (CssBaseline styles <pre>) at caption size. */
const preSx = {
  m: 0,
  p: 1.5,
  borderRadius: 1,
  bgcolor: 'action.hover',
  fontSize: (theme: Theme) => theme.typography.caption.fontSize,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
} as const;

interface Props {
  open: boolean;
  workflowId: string;
  workflowName: string;
  onClose: () => void;
}

/**
 * What a saved workflow would give the AI on a call with one lead: the live
 * data its steps read and the exact instructions. No call is placed and
 * nothing changes.
 */
export default function PreviewDialog({ open, workflowId, workflowName, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [lead, setLead] = useState<PreviewLead | null>(null);
  const [load, { data, loading, error }] = useLazyQuery(CRM_CALL_WORKFLOW_PREVIEW, { fetchPolicy: 'network-only' });
  const preview = data?.crmCallWorkflowPreview;

  // A refusal (lead not found, no access) is shown from `error` below.
  const run = (picked: PreviewLead) =>
    load({ variables: { id: workflowId, entity_type: picked.entity_type, lead_id: picked.id } }).catch(() => undefined);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{t('crm.callWorkflow.preview.title', { vars: { name: workflowName } })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('crm.callWorkflow.preview.noCall')}
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
            <Box sx={{ flex: 1 }}>
              <LeadPicker value={lead} onChange={setLead} />
            </Box>
            <DuncitButton variant="contained" onClick={lead ? () => run(lead) : undefined} disabled={!lead} loading={loading}>
              {t('crm.callWorkflow.preview.run')}
            </DuncitButton>
          </Stack>
          {error && <Alert severity="error">{parseApiError(error)}</Alert>}
          {preview && (
            <Stack spacing={1.5} aria-live="polite" data-testid="workflow-preview-result">
              <Typography variant="subtitle2" component="h3">
                {t('crm.callWorkflow.preview.data')}
              </Typography>
              {preview.data.map((item) => (
                <Box key={item.source}>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>
                    {t(CALL_WORKFLOW_DATA_SOURCE_KEYS[item.source])}
                  </Typography>
                  <Box component="pre" sx={preSx}>
                    {prettyJson(item.value)}
                  </Box>
                </Box>
              ))}
              <Typography variant="subtitle2" component="h3">
                {t('crm.callWorkflow.preview.instructions')}
              </Typography>
              <Box component="pre" sx={preSx}>
                {preview.instructions}
              </Box>
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
