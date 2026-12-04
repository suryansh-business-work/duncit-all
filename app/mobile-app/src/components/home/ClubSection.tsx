import { useWindowDimensions } from 'react-native';
import { YStack } from 'tamagui';

import type { ClubWithPods, HomeClub, HomePod } from '@/hooks/useHomeFeed';

import { Reveal } from '@/animations/Reveal';
import { LocalityChip } from '@/components/LocalityChip';
import { PodCard } from '@/components/home/PodCard';
import { ScrollRail } from '@/components/ScrollRail';
import { SectionHeader } from '@/components/SectionHeader';
import { TrackedView, podExposure } from '@/components/clickstream';
import { useClickstreamScroll } from '@/hooks/useClickstreamScroll';
import { useTranslation } from '@/hooks/useTranslation';
import { UI_SPACE } from '@/components/ui-standard';

interface ClubSectionProps extends ClubWithPods {
  onOpenPod: (pod: HomePod) => void;
  /** The category pill over each card's image (mock: "Sports"). */
  categoryLabelOf?: (pod: HomePod) => string | null;
  onOpenClub: (club: HomeClub) => void;
}

/** The widest a club's row card gets — mWeb's ROW_WIDTH cap. */
const ROW_CARD_MAX_WIDTH = 340;

/** One club's rail: the club's name with "See all" (opens the club) above its
 * pods as row cards (the mockup's "Upcoming at" card) — RN port of mWeb's ClubSection. */
export function ClubSection({
  club,
  pods,
  onOpenPod,
  onOpenClub,
  categoryLabelOf,
}: Readonly<ClubSectionProps>) {
  const { t } = useTranslation();
  const sectionTestID = `club-section-${club.club_id}`;
  const onRailScroll = useClickstreamScroll(sectionTestID, true);
  // A row card a screen across (mWeb's min(340px, 100vw - 48px)), so the next card peeks in.
  const rowWidth = Math.min(ROW_CARD_MAX_WIDTH, useWindowDimensions().width - 3 * UI_SPACE.gutter);

  return (
    <YStack testID={sectionTestID} gap={12}>
      <YStack paddingHorizontal={16} gap={6}>
        <SectionHeader
          testID={`${sectionTestID}-header`}
          title={club.club_name}
          actionLabel={t('mweb.home.seeAll')}
          onAction={() => onOpenClub(club)}
          actionTestID={`${sectionTestID}-see-all`}
          actionAriaLabel={club.club_name}
        />
        {/* Two clubs can share a name; the area under it tells their rails apart. */}
        <LocalityChip locality={club.locality} testID="club-section-locality" />
      </YStack>
      <ScrollRail
        testID={`${sectionTestID}-pods`}
        gap={12}
        paddingHorizontal={16}
        onScrolled={onRailScroll}
      >
        {pods.map((pod, index) => (
          <Reveal key={pod.id} index={index} scale>
            <TrackedView {...podExposure(sectionTestID, pod.id, index)}>
              <PodCard
                pod={pod}
                width={rowWidth}
                layout="row"
                showPlace={false}
                onPress={() => onOpenPod(pod)}
                categoryLabel={categoryLabelOf?.(pod)}
              />
            </TrackedView>
          </Reveal>
        ))}
      </ScrollRail>
    </YStack>
  );
}
