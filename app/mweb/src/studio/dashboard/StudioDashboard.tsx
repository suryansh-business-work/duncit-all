import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Stack, Typography } from '@mui/material';
import { VenueSetupCard } from '@duncit/availability-calendar';
import { logs } from '@duncit/logs';
import {
  STUDIO_HOMES,
  studioPathOfRoute,
  studioQuickActions,
  type PartnerStudioMode,
  type StudioOptionItem,
  type SwitchableVenue,
} from '@duncit/utils';
import { VenueSmartHome } from '@duncit/venue-smart/home';
import { DEFAULT_INSIGHT_PERIOD, useInsightWindow } from '@duncit/venue-smart/insights';
import SectionHeader from '../../components/SectionHeader';
import { useStudioEmailGate } from '../../hooks/useStudioEmailGate';
import type { useStudioMenu } from '../../pages/studio-options/useStudioMenu';
import { useUserInfo } from '../../user-info/useUserInfo';
import { studioOptionPath } from '../studioPaths';
import { useStudioCopy } from '../useStudioCopy';
import ActivityCard from './ActivityCard';
import EarningsCard from './EarningsCard';
import { HIGHLIGHTS } from './highlights';
import { AttentionCard, QuickActions } from './StudioOptionTiles';
import { useStudioEarnings } from './useStudioEarnings';

interface Props {
  mode: PartnerStudioMode;
  /** The Studio menu this page already read: its options, red counts and how one opens. */
  menu: ReturnType<typeof useStudioMenu>;
  /** Venue Studio's picked venue; null elsewhere and before the list arrives. */
  venue: SwitchableVenue | null;
}

/** What a venue's home leads with: its setup checklist until it is filled, then Venue Smart, for the picked venue. */
function VenueLead({ venue, open }: Readonly<{ venue: SwitchableVenue; open: (path: string) => void }>): ReactNode {
  return (
    <>
      <VenueSetupCard venueId={venue.id} onOpen={(target) => open(target.path)} />
      <VenueSmartHome
        venueId={venue.id}
        logger={logs.mWeb}
        onOpen={(route) => {
          const path = studioPathOfRoute(route);
          if (path) open(path);
        }}
      />
    </>
  );
}

/**
 * A studio's home, the same as in its own app and in the Duncit app: a
 * greeting, what is waiting, what was earned over the picked period and how it
 * moved, how busy it was, the figures behind it, the everyday options, and the
 * detailed dashboard one tap away. Native twin: studio/screens/DashboardTab.
 */
export default function StudioDashboard({ mode, menu, venue }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const navigate = useNavigate();
  const emailGate = useStudioEmailGate();
  const { me } = useUserInfo();
  const { id, quickActions } = STUDIO_HOMES[mode];
  const [choice, setChoice] = useState(DEFAULT_INSIGHT_PERIOD);
  const { window } = useInsightWindow(choice);
  const earnings = useStudioEarnings(id, window, venue?.id ?? null);
  const Highlights = HIGHLIGHTS[id];
  const firstName = me?.first_name?.trim();

  // The same "verify your email first" gate the Studio menu applies.
  const go = (path: string) => emailGate.guard(mode, () => navigate(path));
  const open = (item: StudioOptionItem) => emailGate.guard(mode, () => menu.open({ mode, item }));
  const items = menu.sections.flatMap((section) => section.items);
  const waiting = items.map((item) => ({ item, count: menu.countFor(item, mode) })).filter((entry) => entry.count > 0);

  return (
    <Stack spacing={3} data-testid="studio-dashboard">
      <Stack spacing={0.5}>
        <Typography component="h2" data-testid="studio-dashboard-greeting" sx={{ fontSize: 24, fontWeight: 700, lineHeight: '32px' }}>
          {firstName ? t('studioApp.dashboard.greeting', { vars: { name: firstName } }) : t('studioApp.dashboard.greetingNoName')}
        </Typography>
        <Typography data-testid="studio-dashboard-lead" sx={{ fontSize: 14, color: 'text.secondary' }}>
          {t('studioApp.dashboard.lead')}
        </Typography>
      </Stack>
      {venue ? <VenueLead venue={venue} open={go} /> : null}
      <AttentionCard waiting={waiting} onOpen={open} />
      <EarningsCard id={id} choice={choice} window={window} onPeriodChange={setChoice} state={earnings} />
      <ActivityCard id={id} earnings={earnings.earnings} />
      <Highlights window={window} earnings={earnings.earnings} venue={venue} />
      <QuickActions actions={studioQuickActions(items, quickActions)} onOpen={open} />
      <SectionHeader
        testId="studio-dashboard-full"
        actionTestId="studio-dashboard-full-open"
        title={t('studioApp.dashboard.details')}
        actionLabel={t('studioApp.dashboard.open')}
        onAction={() => navigate(studioOptionPath(mode, 'dashboard'))}
      />
    </Stack>
  );
}
