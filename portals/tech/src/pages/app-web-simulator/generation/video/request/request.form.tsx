import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../shared/labels';
import { LANGUAGE_KEY } from '../../../studio/options';
import { BLANK_REQUEST, BRIEF_MAX, requestSchema, type RequestForm } from './request.types';

interface Props {
  busy: boolean;
  onSubmit: (values: RequestForm) => Promise<void>;
}

export default function RequestFormBody({ busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => requestSchema({ briefTooLong: t('simulatorStudio.step.tooLong', { vars: { max: BRIEF_MAX } }) }), [t]);
  const { control, handleSubmit } = useForm<RequestForm>({ resolver: zodResolver(schema), defaultValues: BLANK_REQUEST });
  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <Grid size={{ xs: 12, md: 8 }}>
        <RhfTextField control={control} name="brief" label={t('simulatorStudio.generation.brief')} hint={t('simulatorStudio.generation.briefHint')} multiline minRows={2} />
      </Grid>
      <Grid size={{ xs: 12, md: 4 }}>
        <RhfSelect control={control} name="language" label={t('simulatorStudio.options.language')} options={optionsOf(LANGUAGE_KEY, t)} />
      </Grid>
      <FormActionsRow submitLabel={t('simulatorStudio.generation.write')} startIcon={<AutoAwesomeIcon />} busy={busy} />
    </Grid>
  );
}
