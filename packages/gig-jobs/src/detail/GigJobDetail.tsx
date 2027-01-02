import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/app-settings';
import { GIG_JOBS_PATH, gigJobEditPath } from '@duncit/utils';
import { GIG_JOB } from '../documents';
import GigScreenHeader from '../GigScreenHeader';
import { useGigSurface } from '../GigSurfaceProvider';
import { useGigContext } from '../useGigContext';
import GigJobView from './GigJobView';

/** One gig: what it is, what this viewer can do, and the poster's contact — shown once shared, or on "View contact". */
export default function GigJobDetail({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const { go, back, logger } = useGigSurface();
  const { viewer } = useGigContext();
  const { data, loading, error, refetch } = useQuery(GIG_JOB, { variables: { id }, fetchPolicy: 'cache-and-network' });
  const job = data?.gigJob ?? null;

  const body = (): ReactNode => {
    if (loading && !data) {
      return (
        <Stack spacing={2} aria-busy="true">
          <Skeleton variant="text" height={48} />
          <Skeleton variant="rounded" height={220} />
        </Stack>
      );
    }
    if (error && !data) {
      return (
        <Alert
          severity="error"
          action={
            <DuncitButton color="inherit" size="small" onClick={() => fireAndForget(refetch(), logger, 'gig-detail', 'retry')}>
              {t('gigJobs.board.retry')}
            </DuncitButton>
          }
        >
          {t('gigJobs.board.loadFailed')}
        </Alert>
      );
    }
    if (!job) return <Alert severity="info">{t('gigJobs.detail.notFound')}</Alert>;
    return <GigJobView key={job.id} job={job} viewer={viewer} />;
  };

  return (
    <Stack spacing={2} data-testid={job ? 'gig-detail' : 'gig-detail-state'}>
      <GigScreenHeader
        title={job?.is_mine ? t('gigJobs.card.mine') : t('gigJobs.detail.title')}
        // Without the surface's own Back (the Partners console), this goes to the board.
        onBack={back ?? (() => go(GIG_JOBS_PATH))}
        backLabel={t('gigJobs.detail.back')}
        action={
          job?.is_mine && (
            <DuncitButton startIcon={<EditOutlinedIcon />} onClick={() => go(gigJobEditPath(job.id))} data-testid="gig-edit">
              {t('gigJobs.detail.edit')}
            </DuncitButton>
          )
        }
      />
      {body()}
    </Stack>
  );
}
