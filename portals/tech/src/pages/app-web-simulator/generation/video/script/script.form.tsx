import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import type { SimulatorScript, SimulatorScriptInput } from '@duncit/gql-types';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../shared/labels';
import { LANGUAGE_KEY } from '../../../studio/options';
import ScriptLines from './ScriptLines';
import { scriptSchema, toScriptForm, toScriptInput, type ScriptForm } from './script.types';

interface Props {
  script: SimulatorScript;
  busy: boolean;
  onSubmit: (input: SimulatorScriptInput) => Promise<void>;
  /** Whether what is on screen differs from what is saved. */
  onUnsaved: (unsaved: boolean) => void;
}

export default function ScriptFormBody({ script, busy, onSubmit, onUnsaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      scriptSchema({
        lineRequired: t('simulatorStudio.generation.lineRequired'),
        seconds: t('simulatorStudio.generation.lineSeconds'),
        tooLong: (max) => t('simulatorStudio.step.tooLong', { vars: { max } }),
      }),
    [t],
  );
  const { control, handleSubmit, formState } = useForm<ScriptForm>({ resolver: zodResolver(schema), defaultValues: toScriptForm(script) });
  const { isDirty } = formState;
  useEffect(() => {
    onUnsaved(isDirty);
  }, [isDirty, onUnsaved]);

  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit((form) => onSubmit(toScriptInput(form)))}>
      <Grid size={{ xs: 12, md: 8 }}>
        <RhfTextField control={control} name="title" label={t('shell.common.title')} />
      </Grid>
      <Grid size={{ xs: 12, md: 4 }}>
        <RhfSelect control={control} name="language" label={t('simulatorStudio.options.language')} options={optionsOf(LANGUAGE_KEY, t)} />
      </Grid>
      <Grid size={12}>
        <RhfTextField control={control} name="description" label={t('shell.common.description')} multiline minRows={2} />
      </Grid>
      <Grid size={12}>
        <ScriptLines control={control} />
      </Grid>
      <Grid size={12}>
        <RhfTextField control={control} name="caption" label={t('simulatorStudio.generation.socialCaption')} hint={t('simulatorStudio.generation.socialCaptionHint')} multiline minRows={2} />
      </Grid>
      <FormActionsRow submitLabel={t('simulatorStudio.generation.saveScript')} startIcon={<SaveIcon />} busy={busy} disabled={!isDirty} />
    </Grid>
  );
}
