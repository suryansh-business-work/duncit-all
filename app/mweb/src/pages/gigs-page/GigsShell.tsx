import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Stack } from '@mui/material';
import { GigSurfaceProvider, type GigSurfaceConfig } from '@duncit/gig-jobs';
import { logs } from '@duncit/logs';
import { FREELANCER_PROFILE_PATH, GIG_JOBS_PATH, GIG_REPORTS_FLAG } from '@duncit/utils';
import { useAppLocation } from '../../app/AppLocationContext';
import ReportContentDialog from '../../components/content-report/ReportContentDialog';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useGoBack } from '../../hooks/useGoBack';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  children: ReactNode;
  testId: string;
  /** Where Back goes on a deep link, which has no step to go back to. */
  backTo?: string;
}

/**
 * mWeb's frame for every Gig Jobs screen: the reading column, where each
 * screen's back button goes, and in-app links (the freelancer profile is an
 * mWeb route here — Earn with Duncit's freelancer step).
 */
export default function GigsShell({ children, testId, backTo = GIG_JOBS_PATH }: Readonly<Props>) {
  const navigate = useNavigate();
  const back = useGoBack(backTo);
  const { locationId } = useAppLocation();
  const canReport = useFeatureFlag(GIG_REPORTS_FLAG);
  const [reportedId, setReportedId] = useState<string | null>(null);
  const surface = useMemo<GigSurfaceConfig>(
    () => ({
      go: (path) => navigate(path),
      openFreelancerProfile: () => navigate(FREELANCER_PROFILE_PATH),
      back,
      logger: logs.mWeb,
      // The board starts on the header's city, as the pods lists do.
      selectedLocationId: locationId,
      reportGig: canReport ? setReportedId : undefined,
    }),
    [navigate, back, locationId, canReport],
  );

  return (
    <Stack data-testid={testId} spacing={2} sx={{ maxWidth: 720, mx: 'auto', width: '100%', pb: { xs: 10, sm: 8 }, ...RISE_CHILDREN_SX }}>
      <GigSurfaceProvider value={surface}>{children}</GigSurfaceProvider>
      {canReport && <ReportContentDialog targetId={reportedId} kind="GIG" onClose={() => setReportedId(null)} />}
    </Stack>
  );
}
