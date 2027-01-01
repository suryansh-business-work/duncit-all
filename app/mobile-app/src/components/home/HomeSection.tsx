import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

import { SectionHeader } from '@/components/SectionHeader';
import { AIRY_SPACE } from '@/components/ui-standard';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  title: string;
  /** The section's own id; its link is `${testID}-see-all`. */
  testID: string;
  /** Sits right after the title's words (an ⓘ about the section). */
  titleAfter?: ReactNode;
  /** Shows "See all" and opens the full list. */
  onSeeAll?: () => void;
  /** What "See all" opens, spoken; the title by default. */
  seeAllLabel?: string;
  children: ReactNode;
}

/** One section of Home: its title on the page's gutter, then the content edge
 * to edge (a rail pads itself). mWeb twin: home-page/HomeSection. */
export function HomeSection({
  title,
  titleAfter,
  testID,
  onSeeAll,
  seeAllLabel,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack testID={testID} gap={AIRY_SPACE.title}>
      <YStack paddingHorizontal={AIRY_SPACE.gutter} height={24} justifyContent="center">
        <SectionHeader
          testID={`${testID}-header`}
          title={title}
          titleAfter={titleAfter}
          actionLabel={t('mweb.home.seeAll')}
          onAction={onSeeAll}
          actionTestID={`${testID}-see-all`}
          actionAriaLabel={seeAllLabel ?? `${t('mweb.home.seeAll')}, ${title}`}
        />
      </YStack>
      {children}
    </YStack>
  );
}
