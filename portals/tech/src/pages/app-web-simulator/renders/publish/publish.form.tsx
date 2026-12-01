import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { TARGET_KEY } from '../../publishing/labels';
import { optionsOf } from '../../shared/labels';
import { LANGUAGE_KEY, NONE, type Option } from '../../studio/options';
import { TITLE_MAX, publishSchema, toPublishForm, type PublishForm } from './publish.types';

interface Props {
  name: string;
  topics: readonly Option[];
  published: readonly Option[];
  busy: boolean;
  onSubmit: (values: PublishForm) => Promise<void>;
  onCancel: () => void;
}

const HALF = { xs: 12, sm: 6 } as const;

export default function PublishFormBody({ name, topics, published, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      publishSchema({
        titleLength: t('simulatorStudio.publish.titleLength', { vars: { max: TITLE_MAX } }),
        tooLong: (max) => t('simulatorStudio.step.tooLong', { vars: { max } }),
      }),
    [t],
  );
  const { control, handleSubmit } = useForm<PublishForm>({ resolver: zodResolver(schema), defaultValues: toPublishForm(name) });
  const target = useWatch({ control, name: 'target' });

  return (
    <Grid container spacing={1} component="form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <Grid size={HALF}>
        <RhfSelect control={control} name="target" label={t('simulatorStudio.publish.target')} hint={t('simulatorStudio.publish.targetHint')} options={optionsOf(TARGET_KEY, t)} />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="language" label={t('simulatorStudio.options.language')} options={optionsOf(LANGUAGE_KEY, t)} />
      </Grid>
      <Grid size={12}>
        <RhfTextField control={control} name="title" label={t('shell.common.title')} required />
      </Grid>
      <Grid size={12}>
        <RhfTextField control={control} name="description" label={t('shell.common.description')} multiline minRows={2} />
      </Grid>
      {target === 'SOCIAL' ? (
        <Grid size={12}>
          <RhfTextField control={control} name="caption" label={t('simulatorStudio.generation.socialCaption')} hint={t('simulatorStudio.publish.captionHint')} multiline minRows={2} />
        </Grid>
      ) : (
        <>
          <Grid size={HALF}>
            <RhfSelect control={control} name="topic" label={t('simulatorStudio.publish.topic')} options={[{ value: NONE, label: t('simulatorStudio.publish.noTopic') }, ...topics]} />
          </Grid>
          <Grid size={HALF}>
            <RhfSelect control={control} name="replaces_id" label={t('simulatorStudio.publish.replaces')} options={[{ value: NONE, label: t('simulatorStudio.publish.replacesNothing') }, ...published]} />
          </Grid>
        </>
      )}
      <Grid size={HALF}>
        <RhfTextField control={control} name="audience" label={t('simulatorStudio.publish.audience')} />
      </Grid>
      <Grid size={HALF}>
        <RhfTextField control={control} name="application_role" label={t('simulatorStudio.scenarios.role')} />
      </Grid>
      <Grid size={HALF}>
        <RhfTextField control={control} name="application_version" label={t('simulatorStudio.publish.appVersion')} />
      </Grid>
      <FormActionsRow
        submitLabel={t('simulatorStudio.publish.prepare')}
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
