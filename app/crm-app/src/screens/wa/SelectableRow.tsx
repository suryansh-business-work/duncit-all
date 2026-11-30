import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack, useTheme } from 'tamagui';

import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { haptics } from '@/services/haptics';

interface Props {
  /** Who or what the row is, for both of its buttons. */
  name: string;
  ticked: boolean;
  onToggle: () => void;
  onOpen: () => void;
  children: ReactNode;
  testID: string;
}

/** A list card with a tick box at its side: the box picks the row, the rest opens it. */
export function SelectableRow({
  name,
  ticked,
  onToggle,
  onOpen,
  children,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <XStack
      {...SURFACE}
      padding={0}
      borderColor={ticked ? '$primary' : SURFACE.borderColor}
      testID={testID}
    >
      <XStack
        accessible
        role="checkbox"
        aria-checked={ticked}
        aria-label={t('crmApp.wa.select', { vars: { name } })}
        onPress={() => {
          haptics.tap();
          onToggle();
        }}
        width={MOBILE.touch}
        minHeight={MOBILE.touch}
        alignItems="center"
        justifyContent="center"
        testID={`${testID}-tick`}
      >
        <MaterialIcons
          name={ticked ? 'check-box' : 'check-box-outline-blank'}
          size={MOBILE.icon}
          color={ticked ? theme.primary?.val : theme.muted?.val}
        />
      </XStack>
      <YStack
        flex={1}
        role="button"
        aria-label={name}
        onPress={onOpen}
        paddingVertical="$3"
        paddingRight="$3"
        gap="$1"
        pressStyle={{ opacity: 0.7 }}
        testID={`${testID}-open`}
      >
        {children}
      </YStack>
    </XStack>
  );
}
