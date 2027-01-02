import { YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { ScrollRail } from '@/components/ScrollRail';
import { SectionHeader } from '@/components/SectionHeader';
import { useTranslation } from '@/hooks/useTranslation';
import type { ClubMoment } from '@/utils/club-detail';

const SHOWN = 6;
const TILE = { width: 160, height: 160, borderRadius: radii.xs } as const;

/** A rail of the club's newest moments under its pods; See all opens the tab.
 * mWeb twin: ClubMomentsPreview. */
export function ClubMomentsPreview({
  moments,
  onSeeAll,
}: Readonly<{ moments: ClubMoment[]; onSeeAll: () => void }>) {
  const { t } = useTranslation();
  if (moments.length === 0) return null;

  return (
    <YStack gap={10} testID="club-moments-preview">
      <SectionHeader
        title={t('mweb.clubDetailsPage.moments')}
        actionLabel={t('mweb.home.seeAll')}
        actionTestID="club-moments-preview-all"
        onAction={onSeeAll}
      />
      <ScrollRail testID="club-moments-preview-rail" gap={12}>
        {moments.slice(0, SHOWN).map((moment, index) => (
          <AppImage
            key={`${index}-${moment.url}`}
            source={{ uri: moment.url }}
            accessibilityLabel={t('mweb.a11y.imageOf', {
              vars: { current: index + 1, total: moments.length },
            })}
            style={TILE}
            resizeMode="cover"
          />
        ))}
      </ScrollRail>
    </YStack>
  );
}
