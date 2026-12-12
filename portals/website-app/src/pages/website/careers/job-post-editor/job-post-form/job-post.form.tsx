import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/SaveOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import DescriptionSection from './DescriptionSection';
import PaySection from './PaySection';
import PublishSection from './PublishSection';
import RoleSection from './RoleSection';
import { jobPostSchema, type JobPostFormOutput, type JobPostFormValues } from './job-post.types';

interface Props {
  initialValues: JobPostFormValues;
  defaultHrEmail: string;
  submitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: JobPostFormOutput) => void;
  onCancel: () => void;
}

export default function JobPostForm({ initialValues, defaultHrEmail, submitting, errorMessage, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => jobPostSchema((key, options) => t(key, options)), [t]);
  const { control, handleSubmit, formState } = useForm<JobPostFormValues, unknown, JobPostFormOutput>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as Resolver<JobPostFormValues, unknown, JobPostFormOutput>,
    mode: 'onTouched',
  });
  const invalid = formState.submitCount > 0 && !formState.isValid;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack spacing={2} sx={{ maxWidth: 880 }}>
        <RoleSection control={control} />
        <DescriptionSection control={control} />
        <PaySection control={control} />
        <PublishSection control={control} defaultHrEmail={defaultHrEmail} />
        {invalid && <Alert severity="error">{t('websiteApp.careers.errors.fix')}</Alert>}
        {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel} disabled={submitting}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={submitting}>
            {t('shell.common.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
