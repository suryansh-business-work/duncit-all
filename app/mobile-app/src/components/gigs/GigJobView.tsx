import { canRevealGigContact, type GigJob, type GigViewer } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { GigContactCard } from './GigContactCard';
import { GigDetailDock } from './GigDetailDock';
import { GigFacts } from './GigFacts';
import { GigInterestsList } from './GigInterestsList';
import { GigJobSummary } from './GigJobSummary';
import { GigReportAction } from './GigReportAction';
import { useGigContactReveal } from './useGigContactReveal';

interface Props {
  job: GigJob;
  viewer: Pick<GigViewer, 'is_freelancer'> | null;
  onChanged: (job: GigJob) => void;
}

/** A loaded gig. The poster reads who is interested first; everyone else, the facts. mWeb twin: GigJobView. */
export function GigJobView({ job, viewer, onChanged }: Readonly<Props>) {
  const { contact: revealed, busy, failed, reveal } = useGigContactReveal(job.id);
  const shared = job.is_mine ? null : (job.contact ?? revealed);
  const canReveal = !revealed && canRevealGigContact(job);
  const dockRoom = useMeasuredHeight();

  return (
    <>
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 16 + dockRoom.height,
          gap: 12,
        }}
      >
        <GigJobSummary job={job} />
        {job.is_mine ? <GigInterestsList jobId={job.id} /> : null}
        <GigFacts job={job} />
        {shared ? <GigContactCard contact={shared} /> : null}
        <GigReportAction job={job} />
      </RefreshScrollView>
      <GigDetailDock
        job={job}
        viewer={viewer}
        onChanged={onChanged}
        onReveal={canReveal ? reveal : null}
        revealing={busy}
        revealFailed={failed}
        onLayout={dockRoom.onLayout}
      />
    </>
  );
}
