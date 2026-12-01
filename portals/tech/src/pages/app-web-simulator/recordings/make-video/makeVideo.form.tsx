import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../shared/labels';
import { ASPECT_KEY, PRESET_KEY } from '../../studio/options';
import { NAME_MAX, makeVideoSchema, toMakeVideoForm, type MakeVideoForm } from './makeVideo.types';

interface Props {
  title: string;
  busy: boolean;
  onSubmit: (values: MakeVideoForm) => Promise<void>;
  onCancel: () => void;
}

const HALF = { xs: 12, sm: 6 } as const;

export default function MakeVideoFormBody({ title, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVideoSchema({ nameLength: t('simulatorStudio.recordings.titleLength', { vars: { max: NAME_MAX } }) }), [t]);
  const { control, handleSubmit } = useForm<MakeVideoForm>({ resolver: zodResolver(schema), defaultValues: toMakeVideoForm(title) });
  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <Grid size={12}>
        <RhfTextField control={control} name="name" label={t('shell.common.name')} required />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="preset" label={t('simulatorStudio.options.preset')} options={optionsOf(PRESET_KEY, t)} />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="aspect" label={t('simulatorStudio.options.aspect')} options={optionsOf(ASPECT_KEY, t)} />
      </Grid>
      <Grid size={12}>
        <RhfSwitch control={control} name="auto_edit" label={t('simulatorStudio.recordings.autoEdit')} hint={t('simulatorStudio.recordings.autoEditHint')} />
      </Grid>
      <FormActionsRow
        submitLabel={t('simulatorStudio.recordings.makeVideo')}
        busy={busy}
        secondaryAction={
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
        }
      />
    </Grid>
  );
}
