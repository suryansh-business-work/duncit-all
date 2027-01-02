import { useMemo } from 'react';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import ClubPodsScheduleSection from './ClubPodsScheduleSection';
import ClubMomentsSection from './ClubMomentsSection';
import ClubMomentsPreview from './ClubMomentsPreview';
import ClubBulletsSection from './ClubBulletsSection';
import ClubFaqsSection from './ClubFaqsSection';
import ClubHostsSection from './ClubHostsSection';
import ClubAdminsSection from './ClubAdminsSection';
import type { Translate } from '../../i18n/fallback';
import { useTranslation } from '../../i18n/useTranslation';

export type SegmentKey = 'PODS' | 'MOMENTS' | 'ABOUT' | 'FAQS' | 'HOSTS';

interface Props {
  club: any;
  pods: any[];
  onOpenPod: (id: string) => void;
}

interface RenderCtx extends Props {
  moments: any[];
  onSeeMoments: () => void;
}

/** Random sample of the club's pods' media — the Moments tab. */
export const pickPodMoments = (pods: any[], limit: number) => {
  const all = pods.flatMap((pod) => pod.pod_images_and_videos ?? []);
  return [...all].sort(() => Math.random() - 0.5).slice(0, limit);
};

const ABOUT_KEYS = [
  ['who_we_are', 'mweb.common.whoWeAre'],
  ['what_we_do', 'mweb.common.whatWeDo'],
  ['perks', 'mweb.common.perks'],
  ['values', 'mweb.common.values'],
] as const;

function renderPods(ctx: RenderCtx) {
  const schedule = <ClubPodsScheduleSection pods={ctx.pods} onOpen={ctx.onOpenPod} />;
  return (
    <Stack spacing={3}>
      {/* The anchor goes HERE and not inside ClubPodsScheduleSection, which the
          Venue Details page renders too: an anchor in the shared component
          resolves on the venue page as well. A club with nothing scheduled has
          nothing to spotlight, so it is left out. */}
      {ctx.pods.length === 0 ? schedule : <Box data-tour="club-pods">{schedule}</Box>}
      <ClubMomentsPreview moments={ctx.moments} onSeeAll={ctx.onSeeMoments} />
    </Stack>
  );
}

function renderSegment(active: SegmentKey, ctx: RenderCtx, t: Translate) {
  if (active === 'MOMENTS') return <ClubMomentsSection moments={ctx.moments} />;
  if (active === 'ABOUT') {
    return (
      <Stack spacing={2}>
        {ABOUT_KEYS.map(([field, key]) => (
          <ClubBulletsSection key={field} title={t(key)} items={ctx.club[field]} />
        ))}
      </Stack>
    );
  }
  if (active === 'FAQS') return <ClubFaqsSection faqs={ctx.club.faqs} />;
  if (active === 'HOSTS') {
    return (
      <Stack spacing={2}>
        <ClubHostsSection hosts={ctx.club.hosts ?? []} />
        <ClubAdminsSection admins={ctx.club.club_admins ?? []} />
      </Stack>
    );
  }
  return renderPods(ctx);
}

/** The club page's underline tabs — Pods, Moments, About, Hosts, FAQs; empty
 * ones are hidden. The open tab is held in the URL. */
export default function ClubSegments({ club, pods, onOpenPod }: Readonly<Props>) {
  const { t } = useTranslation();
  const moments = useMemo(() => pickPodMoments(pods, 12), [pods]);
  const items = useMemo<DuncitTabItem<SegmentKey>[]>(() => {
    const hasAbout = ABOUT_KEYS.some(([field]) => (club[field] ?? []).length > 0);
    const all: ReadonlyArray<readonly [SegmentKey, string, boolean]> = [
      ['PODS', t('mweb.clubDetails.tabPods'), true],
      ['MOMENTS', t('mweb.clubDetails.tabMoments'), moments.length > 0],
      ['ABOUT', t('mweb.clubDetails.tabAbout'), hasAbout],
      ['HOSTS', t('mweb.clubDetails.hosts'), (club.hosts ?? []).length + (club.club_admins ?? []).length > 0],
      ['FAQS', t('mweb.clubDetails.faqs'), (club.faqs ?? []).length > 0],
    ];
    return all
      .filter(([, , available]) => available)
      .map(([value, label]) => ({ value, label, testId: `club-tab-${value}` }));
  }, [club, moments.length, t]);
  const tabs = useTabParam<SegmentKey>({ items, fallback: 'PODS' });

  return (
    <Stack data-testid="club-segments" spacing={2.5}>
      <DuncitTabs
        {...tabs}
        idPrefix="club"
        variant="scrollable"
        scrollButtons={false}
        sx={{ borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': { minWidth: 0, px: 1.5, fontWeight: 700 } }}
      />
      <Box {...tabPanelProps('club', tabs.value)}>
        {renderSegment(tabs.value, { club, pods, moments, onOpenPod, onSeeMoments: () => tabs.onChange('MOMENTS') }, t)}
      </Box>
    </Stack>
  );
}
