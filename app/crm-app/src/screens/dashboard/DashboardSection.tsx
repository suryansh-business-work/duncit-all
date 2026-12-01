import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { IconAction } from '@/components/settings-editors/IconAction';
import { RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  id: string;
  title: string;
  editing: boolean;
  first: boolean;
  last: boolean;
  onMove: (step: 1 | -1) => void;
  children: ReactNode;
}

/** One section of the dashboard; while it is arranged, framed with its name and Move earlier / later. */
export function DashboardSection({
  id,
  title,
  editing,
  first,
  last,
  onMove,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  if (!editing) return <>{children}</>;
  return (
    <YStack
      gap="$2"
      padding="$2"
      borderRadius={RADII.md}
      borderWidth={1}
      borderColor="$accentText"
      borderStyle="dashed"
      testID={`dashboard-section-${id}`}
    >
      <XStack alignItems="center" gap="$2">
        <Text flex={1} fontWeight="700">
          {title}
        </Text>
        <IconAction
          icon="arrow-upward"
          label={`${t('shell.dashboard.moveEarlier')}: ${title}`}
          onPress={() => onMove(-1)}
          disabled={first}
          testID={`dashboard-earlier-${id}`}
        />
        <IconAction
          icon="arrow-downward"
          label={`${t('shell.dashboard.moveLater')}: ${title}`}
          onPress={() => onMove(1)}
          disabled={last}
          testID={`dashboard-later-${id}`}
        />
      </XStack>
      {children}
    </YStack>
  );
}
