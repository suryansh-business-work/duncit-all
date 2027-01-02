import { Stack } from '@mui/material';
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { canReportGig, canRevealGigContact, gigViewerAction, type GigJob, type GigViewer } from '@duncit/utils';
import { useGigSurface } from '../GigSurfaceProvider';
import GigContactCard from './GigContactCard';
import GigDetailDock from './GigDetailDock';
import GigInterestsList from './GigInterestsList';
import GigJobFacts from './GigJobFacts';
import GigJobSummary from './GigJobSummary';
import { useGigContactReveal } from './useGigContactReveal';

/** A loaded gig. The poster reads who is interested first; everyone else, the facts. */
export default function GigJobView({ job, viewer }: Readonly<{ job: GigJob; viewer: GigViewer | null }>) {
  const { t } = useTranslation();
  const { reportGig } = useGigSurface();
  const { contact: revealed, busy, failed, reveal } = useGigContactReveal(job.id);
  const shared = job.is_mine ? null : (job.contact ?? revealed);
  const canReveal = !revealed && canRevealGigContact(job);

  return (
    <Stack spacing={2}>
      <GigJobSummary job={job} />
      {job.is_mine && <GigInterestsList jobId={job.id} />}
      <GigJobFacts job={job} />
      {shared && <GigContactCard contact={shared} />}
      {reportGig && canReportGig(job) && (
        <DuncitButton
          startIcon={<OutlinedFlagIcon />}
          onClick={() => reportGig(job.id)}
          data-testid="gig-report"
          sx={{ alignSelf: 'center', color: 'text.secondary' }}
        >
          {t('contentReport.reportGig')}
        </DuncitButton>
      )}
      <GigDetailDock
        job={job}
        action={gigViewerAction(job, viewer)}
        onReveal={canReveal ? reveal : null}
        revealing={busy}
        revealFailed={failed}
      />
    </Stack>
  );
}
