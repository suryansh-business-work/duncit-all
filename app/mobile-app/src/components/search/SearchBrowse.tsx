import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { coverImageUrl } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import { PodCard } from '@/components/home/PodCard';
import { ScrollRail } from '@/components/ScrollRail';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { SearchClubResult } from '@/hooks/useSearch';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

type SearchPod = SearchClubResult['upcoming_pods'][number];

const THUMB = 56;

interface RowProps {
  club: SearchClubResult['club'];
  categoryName: string | null;
  first: boolean;
  onOpen: () => void;
}

/** One compact club row: thumb, name, category, chevron. */
function ClubRow({ club, categoryName, first, onOpen }: Readonly<RowProps>) {
  const { accent, muted } = useThemeColors();
  const image = coverImageUrl(club.club_feature_images_and_videos);
  return (
    <XStack
      testID={`search-browse-club-${club.id}`}
      role="button"
      tabIndex={0}
      aria-label={[club.club_name, categoryName].filter(Boolean).join(', ')}
      onPress={onOpen}
      alignItems="center"
      gap={12}
      paddingVertical={10}
      borderTopWidth={first ? 0 : 1}
      borderColor="$cardBorder"
      pressStyle={PRESS_STYLE.control}
    >
      <YStack
        width={THUMB}
        height={THUMB}
        borderRadius={radii.xs}
        overflow="hidden"
        backgroundColor="$soft"
        alignItems="center"
        justifyContent="center"
      >
        {image ? (
          <AppImage
            source={{ uri: image }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
        ) : (
          <MaterialIcons name="groups" size={26} color={accent} />
        )}
      </YStack>
      <YStack flex={1} minWidth={0} gap={2}>
        <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
          {club.club_name}
        </Text>
        {categoryName ? (
          <Text fontSize={12} color="$muted" numberOfLines={1}>
            {categoryName}
          </Text>
        ) : null}
      </YStack>
      <MaterialIcons name="chevron-right" size={22} color={muted} />
    </XStack>
  );
}

interface Props {
  happening: SearchClubResult[];
  moreClubs: SearchClubResult[];
  categoryNameOf: (club: SearchClubResult['club']) => string | null;
  onOpenClub: (clubSlug: string) => void;
  onOpenPod: (pod: SearchPod) => void;
}

/** What is on, before anything is typed: each club's next pod this week, then
 * more clubs as compact rows. mWeb twin: search-page/SearchBrowse. */
export function SearchBrowse({
  happening,
  moreClubs,
  categoryNameOf,
  onOpenClub,
  onOpenPod,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const pods = happening.flatMap((result) => result.upcoming_pods.slice(0, 1));
  return (
    <>
      {pods.length > 0 ? (
        <YStack gap={12} testID="search-browse-happening">
          <SectionHeader title={t('mweb.search.exploreExperiencesHappeningSoon')} />
          <ScrollRail testID="search-browse-pods" gap={12} paddingVertical={2} depth>
            {pods.map((pod) => (
              <PodCard key={pod.id} pod={pod} onPress={() => onOpenPod(pod)} />
            ))}
          </ScrollRail>
        </YStack>
      ) : null}
      {moreClubs.length > 0 ? (
        <YStack gap={12} testID="search-browse-more">
          <SectionHeader title={t('mweb.search.moreClubsWorthExploring')} />
          <SurfaceCard paddingVertical={4}>
            {moreClubs.map((result, index) => (
              <ClubRow
                key={result.club.id}
                club={result.club}
                first={index === 0}
                categoryName={categoryNameOf(result.club)}
                onOpen={() => onOpenClub(result.club.club_id)}
              />
            ))}
          </SurfaceCard>
        </YStack>
      ) : null}
    </>
  );
}
