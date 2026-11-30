import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, MenuItem, Stack, TextField } from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import WaChipsField from '../../components/wa-shared/WaChipsField';
import { waAddLeadsDefaults, waAddLeadsSchema } from './wa-add-leads.schema';
import type { WaAddLeadsFormProps, WaAddLeadsFormValues } from './wa-add-leads.types';

/** Tags and a list for the people about to become leads; both can be left empty. */
export default function WaAddLeadsForm({ lists, listsFailed = false, busy, error, onSubmit, onCancel }: Readonly<WaAddLeadsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waAddLeadsSchema(t), [t]);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<WaAddLeadsFormValues>({ resolver: zodResolver(schema), defaultValues: waAddLeadsDefaults });
  // One tag that is too long is an error of its own row; too many tags is an error of the field.
  const tagError = Array.isArray(errors.tags) ? errors.tags.find((item) => item?.message)?.message : undefined;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="wa-add-leads-form">
      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        {listsFailed ? <Alert severity="warning">{t('crmWaGen.add.listsFailed')}</Alert> : null}
        <Controller
          name="tags"
          control={control}
          render={({ field }) => (
            <WaChipsField
              label={t('crmWaGen.add.tags')}
              value={field.value}
              onChange={field.onChange}
              error={tagError ?? errors.tags?.message}
              helperText={t('crmWaGen.add.tagsHint')}
              disabled={busy}
              testId="wa-add-tags"
            />
          )}
        />
        <Controller
          name="list_id"
          control={control}
          render={({ field }) => (
            <TextField {...field} select fullWidth size="small" label={t('crmWaGen.add.list')} helperText={t('crmWaGen.add.listHint')} disabled={busy}>
              <MenuItem value="">{t('crmWaGen.add.noList')}</MenuItem>
              {lists.map((list) => (
                <MenuItem key={list.id} value={list.id}>
                  {list.name}
                </MenuItem>
              ))}
            </TextField>
          )}
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" startIcon={<PersonAddIcon />} loading={busy} data-testid="wa-add-submit">
            {t('crmWaGen.add.submit')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
