import { useMemo, useState } from 'react';
import { ScrollView, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { ClubDetail, ClubPod } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { TourAnchor } from '@/tours/TourAnchor';
import type { ClubMoment } from '@/utils/club-detail';
import { ClubAdminsSection } from './ClubAdminsSection';
import { ClubBulletsSection } from './ClubBulletsSection';
import { ClubFaqsSection } from './ClubFaqsSection';
import { ClubHostsRail } from './ClubHostsRail';
import { ClubMomentsPreview } from './ClubMomentsPreview';
import { ClubMomentsRail } from './ClubMomentsRail';
import { ClubPodsSchedule } from './ClubPodsSchedule';

type SegmentKey = 'PODS' | 'MOMENTS' | 'ABOUT' | 'HOSTS' | 'FAQS';

interface Props {
  club: ClubDetail;
  pods: ClubPod[];
  moments: ClubMoment[];
  onOpenPod: (pod: ClubPod) => void;
  onOpenHost: (id: string) => void;
}

const ABOUT_KEYS = [
  ['who_we_are', 'mweb.common.whoWeAre'],
  ['what_we_do', 'mweb.common.whatWeDo'],
  ['perks', 'mweb.common.perks'],
  ['values', 'mweb.common.values'],
] as const;

function renderPods(ctx: Props, onSeeMoments: () => void) {
  const schedule = <ClubPodsSchedule pods={ctx.pods} onOpenPod={ctx.onOpenPod} />;
  return (
    <YStack gap={24}>
      {/* The anchor goes HERE and not inside ClubPodsSchedule, which Venue Details
          renders too: an anchor in the shared component registers on the venue
          screen as well. A club with nothing scheduled has nothing to spotlight,
          so it is left out. */}
      {ctx.pods.length === 0 ? (
        schedule
      ) : (
        <TourAnchor tour="club" anchor="club-pods">
          {schedule}
        </TourAnchor>
      )}
      <ClubMomentsPreview moments={ctx.moments} onSeeAll={onSeeMoments} />
    </YStack>
  );
}

function renderSegment(active: SegmentKey, ctx: Props, t: Translate, onSeeMoments: () => void) {
  if (active === 'MOMENTS') return <ClubMomentsRail moments={ctx.moments} />;
  if (active === 'ABOUT')
    return (
      <YStack gap={16}>
        {ABOUT_KEYS.map(([field, key]) => (
          <ClubBulletsSection key={field} title={t(key)} items={ctx.club[field]} />
        ))}
      </YStack>
    );
  if (active === 'FAQS') return <ClubFaqsSection faqs={ctx.club.faqs} />;
  if (active === 'HOSTS')
    return (
      <YStack gap={16}>
        <ClubHostsRail hosts={ctx.club.hosts} onOpenHost={ctx.onOpenHost} />
        <ClubAdminsSection admins={ctx.club.club_admins} />
      </YStack>
    );
  return renderPods(ctx, onSeeMoments);
}

/** The club page's underline tabs — Pods, Moments, About, Hosts, FAQs; empty
 * ones are hidden. mWeb twin: ClubSegments. */
export function ClubSegments(props: Readonly<Props>) {
  const { t } = useTranslation();
  const { club, moments } = props;
  const segments = useMemo(() => {
    const hasAbout = ABOUT_KEYS.some(([field]) => club[field].length > 0);
    const all: readonly (readonly [SegmentKey, string, boolean])[] = [
      ['PODS', t('mweb.clubDetails.tabPods'), true],
      ['MOMENTS', t('mweb.clubDetails.tabMoments'), moments.length > 0],
      ['ABOUT', t('mweb.clubDetails.tabAbout'), hasAbout],
      ['HOSTS', t('mweb.clubDetails.hosts'), club.hosts.length + club.club_admins.length > 0],
      ['FAQS', t('mweb.clubDetails.faqs'), club.faqs.length > 0],
    ];
    return all.filter(([, , available]) => available);
  }, [club, moments.length, t]);
  const [active, setActive] = useState<SegmentKey>('PODS');

  return (
    <YStack gap={20} testID="club-segments">
      <YStack borderBottomWidth={1} borderColor="$borderColor">
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <XStack role="tablist" gap={4}>
            {segments.map(([key, label]) => (
              <XStack
                key={key}
                testID={`club-tab-${key}`}
                role="tab"
                aria-selected={active === key}
                tabIndex={0}
                onPress={() => setActive(key)}
                height={48}
                paddingHorizontal={12}
                alignItems="center"
                justifyContent="center"
                borderBottomWidth={2}
                borderColor={active === key ? '$primary' : 'transparent'}
                pressStyle={PRESS_STYLE.control}
              >
                <Text fontSize={14} fontWeight="700" color={active === key ? '$color' : '$muted'}>
                  {label}
                </Text>
              </XStack>
            ))}
          </XStack>
        </ScrollView>
      </YStack>
      {renderSegment(active, props, t, () => setActive('MOMENTS'))}
    </YStack>
  );
}
