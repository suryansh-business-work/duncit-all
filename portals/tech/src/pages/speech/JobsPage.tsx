import { useRef } from 'react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { PageHeader } from '@duncit/ui';
import JobsTable from './JobsTable';

/** Tech › Speech Intelligence › Job Queue. */
export default function SpeechJobsPage() {
  const { t } = useTranslation();
  const refetchRef = useRef<(() => void) | null>(null);
  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('speech.jobs.title')}
        subtitle={t('speech.jobs.subtitle')}
        actions={
          <DuncitButton variant="outlined" onClick={() => refetchRef.current?.()}>
            {t('speech.refresh')}
          </DuncitButton>
        }
      />
      <JobsTable tableId="tech-speech-jobs" refetchRef={refetchRef} />
    </Stack>
  );
}
