import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { sectionPodHistory } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { appFormatter } from '@/utils/app-formatter';
import type { PodMembership } from '@/utils/pod-history';

import { PodHistoryNextCard } from './PodHistoryNextCard';
import { PodHistoryRow } from './PodHistoryRow';
import { RiseItem } from '@/animations/RiseItem';

interface Props {
  items: PodMembership[];
  onOpen: (membershipId: string) => void;
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <YStack>
      {title ? (
        <Text
          role="heading"
          fontSize={18}
          lineHeight={26}
          fontWeight="700"
          color="$color"
          marginBottom={14}
        >
          {title}
        </Text>
      ) : null}
      {children}
    </YStack>
  );
}

/** The next pod, the ones after it, then the past month by month. mWeb twin:
 * PodHistorySections. */
export function PodHistorySections({ items, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { next, upcoming, months } = sectionPodHistory(items);
  // The sections above the months, so each month takes the turn after them.
  const before = Number(Boolean(next)) + Number(upcoming.length > 0);
  const rows = (list: PodMembership[]) =>
    list.map((item) => <PodHistoryRow key={item.id} item={item} onPress={() => onOpen(item.id)} />);

  return (
    <YStack testID="pod-history-list" gap={spacing.sectionGap}>
      {next ? (
        <RiseItem index={0}>
          <Section title={t('mweb.podHistory.nextUp')}>
            <PodHistoryNextCard item={next} onPress={() => onOpen(next.id)} />
          </Section>
        </RiseItem>
      ) : null}
      {upcoming.length > 0 ? (
        <RiseItem index={Number(Boolean(next))}>
          <Section title={t('mweb.podHistory.upcomingHeading')}>{rows(upcoming)}</Section>
        </RiseItem>
      ) : null}
      {months.map((month, index) => (
        <RiseItem key={month.key} index={before + index}>
          <Section title={month.date ? appFormatter().formatPattern(month.date, 'MMMM yyyy') : ''}>
            {rows(month.items)}
          </Section>
        </RiseItem>
      ))}
    </YStack>
  );
}
