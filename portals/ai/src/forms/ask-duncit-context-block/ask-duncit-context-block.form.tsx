import { useMemo } from 'react';
import { Controller, useForm, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import Grid from '@mui/material/Grid';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { roleLabelKey } from '@duncit/utils';
import { CONTEXT_APPS, CONTEXT_PAGES } from '../../pages/ask-duncit/shared/accessTypes';
import ChipGroup from '../../pages/ask-duncit/shared/ChipGroup';
import { ROLE_KEYS } from '../../pages/ask-duncit/shared/types';
import { buildAskDuncitContextBlockSchema, type AskDuncitContextBlockFormProps, type AskDuncitContextBlockValues } from './ask-duncit-context-block.types';

type BlockResolver = Resolver<AskDuncitContextBlockValues, unknown, AskDuncitContextBlockValues>;
type BlockControl = Control<AskDuncitContextBlockValues, unknown, AskDuncitContextBlockValues>;

const asIs = (values: readonly string[]) => values.map((value) => ({ key: value, label: value }));

function RhfChips({ control, name, label, hint, options }: Readonly<{ control: BlockControl; name: 'audience_roles' | 'surfaces' | 'entity_types'; label: string; hint?: string; options: ReadonlyArray<{ key: string; label: string }> }>) {
  return <Controller control={control} name={name} render={({ field }) => <ChipGroup id={`ask-duncit-block-${name}`} label={label} hint={hint} options={options} value={field.value} onChange={field.onChange} />} />;
}

function RhfDateTime({ control, name, label }: Readonly<{ control: BlockControl; name: 'starts_at' | 'ends_at'; label: string }>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <DateTimePicker
          label={label}
          value={field.value}
          onChange={field.onChange}
          slotProps={{ field: { clearable: true }, textField: { fullWidth: true, error: Boolean(fieldState.error), helperText: fieldState.error?.message ?? ' ' } }}
        />
      )}
    />
  );
}

/** One piece of custom prompt context (RHF + Zod). The dialog's submit button targets the form by id. */
export default function AskDuncitContextBlockForm({ formId, initialValues, onSubmit }: Readonly<AskDuncitContextBlockFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAskDuncitContextBlockSchema(t), [t]);
  const { control, handleSubmit } = useForm<AskDuncitContextBlockValues, unknown, AskDuncitContextBlockValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as unknown as BlockResolver,
    mode: 'onTouched',
  });
  const roles = useMemo(() => ROLE_KEYS.map((role) => ({ key: role, label: t(roleLabelKey(role)) })), [t]);

  return (
    <Stack component="form" id={formId} noValidate onSubmit={handleSubmit(onSubmit)} data-testid="ask-duncit-context-block-form" sx={{ gap: 2.5, pt: 1 }}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 8 }}>
          <RhfTextField control={control} name="title" label={t('ai.askDuncit.context.blockTitle')} fullWidth required />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="priority" type="number" label={t('ai.askDuncit.context.priority')} hint={t('ai.askDuncit.context.priorityHint')} fullWidth />
        </Grid>
      </Grid>
      <RhfTextField control={control} name="body" label={t('ai.askDuncit.context.body')} hint={t('ai.askDuncit.context.bodyHint')} multiline minRows={6} fullWidth required />
      <RhfSwitch control={control} name="enabled" label={t('ai.askDuncit.context.enabled')} />
      <RhfChips control={control} name="audience_roles" label={t('ai.askDuncit.context.roles')} hint={t('ai.askDuncit.context.everywhereHint')} options={roles} />
      <RhfTextField control={control} name="user_ids" label={t('ai.askDuncit.context.people')} hint={t('ai.askDuncit.context.peopleHint')} multiline minRows={2} fullWidth />
      <RhfChips control={control} name="surfaces" label={t('ai.askDuncit.context.apps')} hint={t('ai.askDuncit.context.everywhereHint')} options={asIs(CONTEXT_APPS)} />
      <RhfChips control={control} name="entity_types" label={t('ai.askDuncit.context.pages')} hint={t('ai.askDuncit.context.everywhereHint')} options={asIs(CONTEXT_PAGES)} />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <RhfDateTime control={control} name="starts_at" label={t('ai.askDuncit.context.starts')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <RhfDateTime control={control} name="ends_at" label={t('ai.askDuncit.context.ends')} />
        </Grid>
      </Grid>
    </Stack>
  );
}
