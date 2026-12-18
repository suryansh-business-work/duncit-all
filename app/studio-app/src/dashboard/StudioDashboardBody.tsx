import { useMemo, useState } from 'react';
import { fromZonedTime } from 'date-fns-tz';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { PartnerStudioMode, StudioOptionItem } from '@duncit/utils';

import { SectionHeader } from '@/components/SectionHeader';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import type { DashboardVenue } from '@/hooks/useStudioDashboards';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import type { StudioTabParamList } from '@studio/navigation/tabs';
import { studioEntry, useStudioAppMenu } from '@studio/studio/useStudioAppMenu';
import type { StudioVariant } from '@studio/variant/studioVariants';

import { AttentionCard, type AttentionItem } from './AttentionCard';
import { ActivityCard } from './earnings/ActivityCard';
import { EarningsCard } from './earnings/EarningsCard';
import { useStudioEarnings, type EarningStudio } from './earnings/useStudioEarnings';
import { HIGHLIGHTS } from './highlights';
import { DEFAULT_PERIOD, dashboardWindow } from '@/components/dashboard-period/dashboardPeriod';
import { QuickActions, quickActions } from './QuickActions';

type Navigation = NativeStackNavigationProp<StudioStackParamList & StudioTabParamList>;

interface Props {
  studio: StudioVariant;
  studioId: EarningStudio;
  mode: PartnerStudioMode;
  /** Venue Studio's picked venue: its figures are always that venue's. */
  venue?: DashboardVenue | null;
}

/**
 * A studio's home, below the greeting, in the order a partner reads it: what
 * is waiting on them (only when something is), what they earned over the
 * period they pick and how it moved, how busy it was, the figures behind it, the everyday
 * actions, and the detailed dashboard one tap away. Every figure is the
 * Partner console's own.
 */
export function StudioDashboardBody({ studio, studioId, mode, venue = null }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const navigation = useNavigation<Navigation>();
  const menu = useStudioAppMenu(mode);
  const emailGate = useStudioEmailGate();
  const { timeZone, ...fmt } = useDateFormat();
  const today = fmt.dayKey(fmt.now());
  const [choice, setChoice] = useState(DEFAULT_PERIOD);
  // Rebuilt when the period, the business zone or the day changes, never per
  // render: read at noon of today in the zone, which is that day wherever the phone is.
  const window = useMemo(
    () => dashboardWindow(choice, fromZonedTime(`${today}T12:00:00`, timeZone), timeZone),
    [choice, timeZone, today],
  );
  const earnings = useStudioEarnings(studioId, window, venue?.id ?? null);
  const Highlights = HIGHLIGHTS[studioId];
  const fullDashboard = studio.fullDashboard;

  // The same "verify your email first" gate the Studio menu applies to every option.
  const open = (item: StudioOptionItem) =>
    emailGate.guard(mode, () => menu.open(studioEntry(mode, item)));
  const waiting: AttentionItem[] = menu.items
    .map((item) => ({ item, count: menu.countFor(item, mode) }))
    .filter((entry) => entry.count > 0);

  return (
    <>
      {waiting.length > 0 ? <AttentionCard waiting={waiting} onOpen={open} /> : null}
      <EarningsCard
        studio={studioId}
        choice={choice}
        window={window}
        onPeriodChange={setChoice}
        state={earnings}
      />
      <ActivityCard studio={studioId} earnings={earnings.earnings} />
      <Highlights window={window} earnings={earnings.earnings} venue={venue} />
      <QuickActions actions={quickActions(menu.items, studio.quickActions)} onOpen={open} />
      {fullDashboard ? (
        <SectionHeader
          title={t('studioApp.dashboard.details')}
          actionLabel={t('studioApp.dashboard.open')}
          onAction={() => navigation.navigate(fullDashboard)}
          testID="studio-dashboard-full"
          actionTestID="studio-dashboard-full-open"
        />
      ) : null}
      {emailGate.dialog}
    </>
  );
}
