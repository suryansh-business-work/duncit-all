import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import {
  CAREER_SETTINGS,
  CREATE_JOB_POST,
  JOB_POST,
  UPDATE_JOB_POST,
  type CareerSettingsValues,
  type JobPostDetail,
} from '../queries';
import { JobPostForm, blankJobPost, toJobPostInput, toJobPostValues, type JobPostFormOutput } from './job-post-form';
import JobStats from './JobStats';

/** `/careers/new` and `/careers/:jobId`. */
export default function JobPostEditorPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { jobId } = useParams();
  const settings = useQuery<{ careerSettings: CareerSettingsValues }>(CAREER_SETTINGS, { fetchPolicy: 'network-only' });
  const existing = useQuery<{ jobPost: JobPostDetail }>(JOB_POST, {
    variables: { jobId },
    skip: !jobId,
    fetchPolicy: 'network-only',
  });
  const [createJob] = useMutation(CREATE_JOB_POST);
  const [updateJob] = useMutation(UPDATE_JOB_POST);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const defaults = settings.data?.careerSettings;
  const job = jobId ? existing.data?.jobPost : undefined;
  const backToList = () => navigate('/careers');

  const save = async (values: JobPostFormOutput) => {
    setSubmitting(true);
    setSaveError(null);
    try {
      const input = toJobPostInput(values);
      if (jobId) await updateJob({ variables: { jobId, input } });
      else await createJob({ variables: { input } });
      notifySuccess(t('websiteApp.careers.saved'));
      backToList();
    } catch (error) {
      setSaveError(parseApiError(error));
      setSubmitting(false);
    }
  };

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t(jobId ? 'websiteApp.careers.editTitle' : 'websiteApp.careers.createTitle')}
        subtitle={job?.post.title}
        titleWeight={700}
        actions={
          <DuncitButton startIcon={<ArrowBackIcon />} onClick={backToList}>
            {t('websiteApp.careers.back')}
          </DuncitButton>
        }
      />
      <QueryGuard loading={settings.loading || existing.loading} error={settings.error ?? existing.error}>
        {() =>
          defaults && (
            <>
              {job && <JobStats job={job} />}
              <JobPostForm
                key={jobId ?? 'new'}
                initialValues={job ? toJobPostValues(job) : blankJobPost(defaults.default_expiry_days)}
                defaultHrEmail={defaults.hr_email}
                submitting={submitting}
                errorMessage={saveError}
                onSubmit={save}
                onCancel={backToList}
              />
            </>
          )
        }
      </QueryGuard>
    </Stack>
  );
}
