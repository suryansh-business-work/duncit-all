import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, DialogContent, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { LEAD_TYPES, LEAD_TYPE_LABEL } from '../copy';
import LeadField from './LeadField';
import { blankLeadMap, leadMapInput, leadMapSchema, type LeadMapFormProps, type LeadMapValues } from './lead-map.types';

/** Whose lead this person is: the kind, the lead, and whether their profile goes on it. Nothing already on the lead is replaced. */
export default function LeadMapForm({ conversationId, person, busy, onCancel, onSubmit }: Readonly<LeadMapFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => leadMapSchema(t), [t]);
  const { control, handleSubmit } = useForm<LeadMapValues>({ defaultValues: blankLeadMap(), resolver: zodResolver(schema) as unknown as Resolver<LeadMapValues> });
  const type = useWatch({ control, name: 'type' });
  const types = [{ value: '', label: t('marketing.chats.leadAnyType') }, ...LEAD_TYPES.map((value) => ({ value, label: t(LEAD_TYPE_LABEL[value]) }))];
  const save = handleSubmit(async (values) => {
    const input = leadMapInput(values);
    if (input) await onSubmit(input);
  });
  return (
    <form noValidate onSubmit={save} data-testid="lead-map-form">
      <DialogContent>
        <Stack spacing={1} sx={{ pt: 1 }}>
          <RhfSelect control={control} name="type" label={t('marketing.chats.leadType')} options={types} hint={t('marketing.chats.leadTypeHint')} />
          <LeadField control={control} conversationId={conversationId} type={type} />
          <RhfSwitch control={control} name="update_social" label={t('marketing.chats.leadSocial')} hint={t('marketing.chats.leadSocialHint', { vars: { person } })} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="lead-map-save">
          {t('marketing.chats.map')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
