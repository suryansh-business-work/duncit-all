import { useEffect } from 'react';
import { useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect } from '@duncit/forms';
import { formatDateTime } from '@duncit/datetime';
import { formatMoney } from '@duncit/utils';
import { useTranslation, type Translate } from '@duncit/shell';
import RefundLedger from './RefundLedger';
import RevokeSummary from './RevokeSummary';
import { blockedMessage } from './revoke.messages';
import type { PodRevokePreview, PodRevokeSlot } from './queries';
import type { RevokeDialogProps, RevokeValues } from './revoke.types';

const EMPTY: RevokeValues = { venue_slot_id: '' };

/** A replacement slot is required only when the pod's own slot cannot come back. */
export const buildRevokeSchema = (requiresReplacement: boolean, t: Translate) =>
  z.object({
    venue_slot_id: requiresReplacement
      ? z.string().trim().min(1, t('admin.pods.revokeReplacementRequired'))
      : z.string().trim(),
  });

export const slotLabel = (slot: PodRevokeSlot, symbol: string): string =>
  [
    `${formatDateTime(slot.start_at)} – ${formatDateTime(slot.end_at)}`,
    slot.space_label,
    formatMoney(slot.price, { symbol, decimals: 2 }),
  ]
    .filter(Boolean)
    .join(' · ');

function ReplacementPicker({ preview, control }: Readonly<{ preview: PodRevokePreview; control: Control<RevokeValues, unknown, RevokeValues> }>) {
  const { t } = useTranslation();
  if (preview.replacement_options.length === 0) return <Alert severity="error">{t('admin.pods.revokeNoReplacement')}</Alert>;
  return (
    <RhfSelect
      control={control}
      name="venue_slot_id"
      label={t('admin.pods.revokeReplacementLabel')}
      hint={t('admin.pods.revokeReplacementHint')}
      required
      fullWidth
      options={preview.replacement_options.map((s) => ({ value: s.id, label: slotLabel(s, preview.currency_symbol) }))}
    />
  );
}

/**
 * The last screen before a cancelled pod is put back on the platform.
 *
 * It prices the decision — refunds already paid, the slot, the minimum-guests
 * rule — and, when the pod's own venue slot is gone, takes the replacement in
 * the same step, so a cancelled pod never has to be restored before it can be
 * moved. Each pick is checked live by the server; Reopen stays disabled until
 * the server says every check passes.
 */
export default function RevokeForm({ open, podTitle, preview, checking, saving, onClose, onSlotChange, onSubmit }: Readonly<RevokeDialogProps>) {
  const { t } = useTranslation();
  const requiresReplacement = !!preview?.requires_replacement_slot;
  const { control, handleSubmit, reset } = useForm<RevokeValues, unknown, RevokeValues>({
    defaultValues: EMPTY,
    resolver: zodResolver(buildRevokeSchema(requiresReplacement, t)) as Resolver<RevokeValues>,
    mode: 'onChange',
  });
  const slot = useWatch({ control, name: 'venue_slot_id' });

  useEffect(() => {
    if (open) reset(EMPTY);
  }, [open, reset]);

  useEffect(() => {
    onSlotChange(slot);
  }, [slot, onSlotChange]);

  const blocked = preview ? preview.blocked_reasons.filter((r) => r !== 'REPLACEMENT_SLOT_REQUIRED') : [];

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))}>
        <DialogTitle>{t('admin.pods.revokeCancellationTitle')}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2">{t('admin.pods.revokeCancellationBody', { vars: { title: podTitle } })}</Typography>
            {preview && <RevokeSummary preview={preview} />}
            {preview && requiresReplacement && <ReplacementPicker preview={preview} control={control} />}
            {preview &&
              blocked.map((reason) => (
                <Alert key={reason} severity="error" role="alert">
                  {blockedMessage(preview, reason, t)}
                </Alert>
              ))}
            <Alert severity="warning">{t('admin.pods.revokeCancellationCaveat')}</Alert>
            <RefundLedger
              refunds={preview?.refunds ?? []}
              lossTotal={preview?.loss_total ?? 0}
              heldTotal={preview?.held_total ?? 0}
              currencySymbol={preview?.currency_symbol ?? ''}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose} disabled={saving}>
            {t('admin.pods.revokeCancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" color="warning" loading={saving} disabled={!preview?.can_revoke || checking}>
            {t('admin.pods.revokeCancellationConfirm')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
