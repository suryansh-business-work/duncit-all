import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, MenuItem, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { FormField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import type { CrmSavedStageLike } from '@duncit/utils';
import type { LeadStagesFormValues } from '../lead-stages.types';

interface Props {
  open: boolean;
  busy: boolean;
  /** The removed stages that still hold leads, in the order of the form's `reassign` rows. */
  removed: readonly CrmSavedStageLike[];
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Removed stages that still hold leads: pick the stage each one's leads move
 * to before the save goes ahead. The targets are the stages in the edited list.
 */
export default function ReassignDialog({ open, busy, removed, onCancel, onConfirm }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { control } = useFormContext<LeadStagesFormValues>();
  const stages = useWatch({ control, name: 'stages' });
  const targets = [...new Set(stages.map((stage) => stage.name.trim()).filter(Boolean))];

  return (
    <Dialog open={open} onClose={busy ? undefined : onCancel} aria-labelledby={titleId} fullWidth maxWidth="sm" data-testid="stages-reassign-dialog">
      <DialogTitle id={titleId}>{t('crmFunnel.stages.reassign.title')}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>{t('crmFunnel.stages.reassign.intro')}</DialogContentText>
        <Stack spacing={1.5}>
          {removed.map((stage, index) => (
            <FormField
              key={stage.id}
              name={`reassign.${index}.to`}
              select
              size="small"
              label={t('crmFunnel.stages.reassign.from', { vars: { name: stage.name, count: stage.lead_count } })}
              slotProps={{ htmlInput: { 'data-testid': `stages-reassign-${index}` } }}
            >
              {targets.map((target) => (
                <MenuItem key={target} value={target}>
                  {target}
                </MenuItem>
              ))}
            </FormField>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('crmFunnel.common.cancel')}
        </DuncitButton>
        <DuncitButton variant="contained" onClick={onConfirm} loading={busy} data-testid="stages-reassign-confirm">
          {t('crmFunnel.stages.reassign.confirm')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
