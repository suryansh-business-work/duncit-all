import { useEffect, useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { MOVE_LEAD_TYPES, MOVE_LEADS_LIMITS } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { CRM_MOVE_LEAD_TYPE_KEY } from '@duncit/utils';
import { moveLeadsDefaults, moveLeadsSchema } from './move-leads.schema';
import type { MoveLeadsFormProps, MoveLeadsSubmit, MoveLeadsValues } from './move-leads.types';

/** Tools → Move leads: which lead type the ticked leads leave, which they become, and why. */
export default function MoveLeadsForm({ busy, selectedCount, onFromChange, onSubmit }: Readonly<MoveLeadsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => moveLeadsSchema(t), [t]);
  const { control, handleSubmit, getValues, setValue } = useForm<MoveLeadsValues, unknown, MoveLeadsSubmit>({
    defaultValues: moveLeadsDefaults,
    resolver: zodResolver(schema) as unknown as Resolver<MoveLeadsValues, unknown, MoveLeadsSubmit>,
    mode: 'onChange',
  });
  const from = useWatch({ control, name: 'from' });

  useEffect(() => {
    // A type cannot move to itself, so a To that now equals From is cleared.
    if (getValues('to') === from) setValue('to', '');
    onFromChange(from);
  }, [from, getValues, setValue, onFromChange]);

  const tooMany = selectedCount > MOVE_LEADS_LIMITS.leads;
  const status = tooMany
    ? t('crm.moveLeads.tooMany', { vars: { max: String(MOVE_LEADS_LIMITS.leads) } })
    : t('crm.moveLeads.selected', { count: selectedCount });

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} aria-label={t('crm.moveLeads.formLabel')} data-testid="move-leads-form">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'flex-start' } }}>
        <RhfTextField control={control} name="from" select label={t('crm.moveLeads.from')} hint={t('crm.moveLeads.fromHint')} disabled={busy} fullWidth>
          {MOVE_LEAD_TYPES.map((type) => (
            <MenuItem key={type} value={type}>
              {t(CRM_MOVE_LEAD_TYPE_KEY[type])}
            </MenuItem>
          ))}
        </RhfTextField>
        <RhfTextField control={control} name="to" select label={t('crm.moveLeads.to')} hint={t('crm.moveLeads.toHint')} disabled={busy} fullWidth>
          {MOVE_LEAD_TYPES.map((type) => (
            <MenuItem key={type} value={type} disabled={type === from}>
              {t(CRM_MOVE_LEAD_TYPE_KEY[type])}
            </MenuItem>
          ))}
        </RhfTextField>
        <RhfTextField control={control} name="reason" label={t('crm.moveLeads.reason')} hint={t('crm.moveLeads.reasonHint')} disabled={busy} fullWidth />
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, mt: 2 }}>
        <DuncitButton type="submit" variant="contained" loading={busy} disabled={selectedCount === 0 || tooMany} data-testid="move-leads-submit">
          {t('crm.moveLeads.submit', { count: selectedCount })}
        </DuncitButton>
        <Typography variant="body2" color={tooMany ? 'error' : 'text.secondary'} role="status" data-testid="move-leads-status">
          {selectedCount === 0 ? t('crm.moveLeads.pickHint') : status}
        </Typography>
      </Stack>
    </form>
  );
}
