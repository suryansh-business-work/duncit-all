import { useEffect, useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { LEAD_TYPES, LEAD_TYPE_LABEL, MOVE_LIMITS } from '../copy';
import { blankMoveLeadsValues, moveLeadsSchema, type MoveLeadsFormProps, type MoveLeadsFormValues, type MoveLeadsSubmit } from './move-leads.types';

export { blankMoveLeadsValues, moveLeadsSchema, toMoveInput } from './move-leads.types';

/** Which lead type the ticked leads leave, which they become, and why. */
export default function MoveLeadsForm({ busy, selectedCount, onFromChange, onSubmit }: Readonly<MoveLeadsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => moveLeadsSchema(t), [t]);
  const { control, handleSubmit, getValues, setValue } = useForm<MoveLeadsFormValues, unknown, MoveLeadsSubmit>({
    defaultValues: blankMoveLeadsValues(),
    resolver: zodResolver(schema) as unknown as Resolver<MoveLeadsFormValues, unknown, MoveLeadsSubmit>,
    mode: 'onChange',
  });
  const from = useWatch({ control, name: 'from' });

  useEffect(() => {
    // A type cannot move to itself, so a To that now equals From is cleared.
    if (getValues('to') === from) setValue('to', '');
    onFromChange(from);
  }, [from, getValues, setValue, onFromChange]);

  const tooMany = selectedCount > MOVE_LIMITS.leads;
  const submit = handleSubmit((values) => onSubmit(values));
  const status = tooMany
    ? t('marketing.moveLeads.tooMany', { vars: { max: String(MOVE_LIMITS.leads) } })
    : t('marketing.moveLeads.selected', { count: selectedCount });

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.moveLeads.formLabel')} data-testid="move-leads-form">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'flex-start' } }}>
        <RhfTextField control={control} name="from" select label={t('marketing.moveLeads.from')} hint={t('marketing.moveLeads.fromHint')} disabled={busy} fullWidth>
          {LEAD_TYPES.map((type) => (
            <MenuItem key={type} value={type}>
              {t(LEAD_TYPE_LABEL[type])}
            </MenuItem>
          ))}
        </RhfTextField>
        <RhfTextField control={control} name="to" select label={t('marketing.moveLeads.to')} hint={t('marketing.moveLeads.toHint')} disabled={busy} fullWidth>
          {LEAD_TYPES.map((type) => (
            <MenuItem key={type} value={type} disabled={type === from}>
              {t(LEAD_TYPE_LABEL[type])}
            </MenuItem>
          ))}
        </RhfTextField>
        <RhfTextField control={control} name="reason" label={t('marketing.moveLeads.reason')} hint={t('marketing.moveLeads.reasonHint')} disabled={busy} fullWidth />
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, mt: 2 }}>
        <DuncitButton type="submit" variant="contained" loading={busy} disabled={selectedCount === 0 || tooMany} data-testid="move-leads-submit">
          {t('marketing.moveLeads.submit', { count: selectedCount })}
        </DuncitButton>
        <Typography variant="body2" color={tooMany ? 'error' : 'text.secondary'} role="status" data-testid="move-leads-status">
          {selectedCount === 0 ? t('marketing.moveLeads.pickHint') : status}
        </Typography>
      </Stack>
    </form>
  );
}
