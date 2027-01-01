import { YStack } from 'tamagui';

import { Reveal } from '@/animations/Reveal';
import { ClubSection } from '@/components/home/ClubSection';
import { HomeEmptyText } from '@/components/home/HomeEmptyText';
import { HomeSection } from '@/components/home/HomeSection';
import { ScrollRail } from '@/components/ScrollRail';
import { AIRY_SPACE } from '@/components/ui-standard';
import { useClickstreamScroll } from '@/hooks/useClickstreamScroll';
import type { ClubWithPods, HomeClub, HomePod } from '@/hooks/useHomeFeed';
import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';

interface Props {
  clubsWithPods: ClubWithPods[];
  /** Nothing to show at all — the empty state takes the rail's place. */
  isEmpty: boolean;
  onOpenPod: (pod: HomePod) => void;
  onOpenClub: (club: HomeClub) => void;
  /** Opens the Clubs tab. */
  onSeeAll: () => void;
  categoryLabelOf?: (pod: HomePod) => string | null;
  categoryIconOf?: (pod: HomePod) => string | null | undefined;
}

/** "Clubs near you": one rail of the clubs with pods coming up, each card
 * carrying its next pods, or the empty state when the feed has nothing. mWeb
 * twin: HomeClubsSection. */
export function HomeClubRails({ clubsWithPods, isEmpty, onSeeAll, ...card }: Readonly<Props>) {
  const { t } = useTranslation();
  const onRailScroll = useClickstreamScroll('home-clubs', true);
  if (isEmpty) return <HomeEmptyText />;
  if (clubsWithPods.length === 0) return null;
  return (
    // One anchor around the whole club list: the Clubs step describes what
    // clubs are, so it highlights the region rather than picking a card.
    <TourAnchor tour="home" anchor="home-clubs">
      <YStack testID="home-club-rails">
        <HomeSection title={t('mweb.home.clubsNearYou')} testID="home-clubs" onSeeAll={onSeeAll}>
          <ScrollRail
            testID="home-clubs-scroll"
            gap={AIRY_SPACE.title}
            paddingHorizontal={AIRY_SPACE.gutter}
            alignItems="flex-start"
            arrows={false}
            depth
            onScrolled={onRailScroll}
          >
            {clubsWithPods.map(({ club, pods }, index) => (
              <Reveal key={club.id} enter={index + 2}>
                <ClubSection club={club} pods={pods} {...card} />
              </Reveal>
            ))}
          </ScrollRail>
        </HomeSection>
      </YStack>
    </TourAnchor>
  );
}
