import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { TITLE_MAX, editSchema, type EditForm } from './edit.types';

interface Props {
  initial: EditForm;
  busy: boolean;
  onSubmit: (values: EditForm) => Promise<void>;
  onCancel: () => void;
}

export default function EditFormBody({ initial, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => editSchema({ titleLength: t('simulatorStudio.recordings.titleLength', { vars: { max: TITLE_MAX } }) }), [t]);
  const { control, handleSubmit } = useForm<EditForm>({ resolver: zodResolver(schema), defaultValues: initial });
  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <Grid size={12}>
        <RhfTextField control={control} name="title" label={t('simulatorStudio.recordings.title')} required />
      </Grid>
      <Grid size={12}>
        <RhfSwitch control={control} name="shared" label={t('simulatorStudio.recordings.shared')} hint={t('simulatorStudio.recordings.sharedHint')} />
      </Grid>
      <FormActionsRow
        submitLabel={t('shell.common.save')}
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
