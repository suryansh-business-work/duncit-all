import { Text, XStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';

export interface PillTab<T extends string> {
  key: T;
  labelKey: string;
  /** Drawn after the label as it is: a count. */
  suffix?: string;
}

interface Props<T extends string> {
  tabs: readonly PillTab<T>[];
  value: T;
  onChange: (tab: T) => void;
  /** Already translated — what the strip is, for a screen reader. */
  ariaLabel: string;
  /** Each tab's test id is `${testIDPrefix}-${key}`. */
  testIDPrefix: string;
  /** Text tabs over a hairline, for a strip inside an already padded page. */
  underline?: boolean;
  /** With `underline`: the Pod Shop's edge-to-edge strip, ink on the picked tab. */
  ink?: boolean;
}

/**
 * A pill strip of two or three tabs over a screen — the native twin of mWeb's
 * DuncitTabs (rule 27). Native has no URL to hold the selection, so the
 * screen keeps it in state and passes it in.
 */
export function PillTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  testIDPrefix,
  underline = false,
  ink = false,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const labelOf = (tab: PillTab<T>) =>
    tab.suffix ? `${t(tab.labelKey)} ${tab.suffix}` : t(tab.labelKey);
  if (underline) {
    const indicator = ink ? '$color' : '$primary';
    return (
      <XStack
        gap={ink ? 28 : 24}
        paddingHorizontal={ink ? spacing.screen : 0}
        borderBottomWidth={1}
        borderColor="$borderColor"
        role="tablist"
        aria-label={ariaLabel}
      >
        {tabs.map((tab) => {
          const selected = value === tab.key;
          return (
            <XStack
              key={tab.key}
              testID={`${testIDPrefix}-${tab.key}`}
              role="tab"
              aria-selected={selected}
              tabIndex={0}
              onPress={() => onChange(tab.key)}
              minHeight={ink ? 44 : 48}
              alignItems="center"
              borderBottomWidth={ink ? 2.5 : 3}
              borderColor={selected ? indicator : 'transparent'}
              pressStyle={PRESS_STYLE.inline}
            >
              <Text
                fontSize={ink ? 16 : 15}
                fontWeight={ink ? '700' : '600'}
                color={selected ? '$color' : '$muted'}
              >
                {labelOf(tab)}
              </Text>
            </XStack>
          );
        })}
      </XStack>
    );
  }
  return (
    <XStack
      gap={8}
      marginHorizontal={16}
      marginTop={12}
      padding={4}
      borderRadius={999}
      backgroundColor="$soft"
      role="tablist"
      aria-label={ariaLabel}
    >
      {tabs.map((tab) => {
        const selected = value === tab.key;
        return (
          <XStack
            hitSlop={hitSlopFor(40)}
            key={tab.key}
            testID={`${testIDPrefix}-${tab.key}`}
            role="tab"
            aria-selected={selected}
            tabIndex={0}
            onPress={() => onChange(tab.key)}
            flex={1}
            height={40}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            backgroundColor={selected ? '$primary' : 'transparent'}
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={13.5} fontWeight="600" color={selected ? '$onPrimary' : '$muted'}>
              {labelOf(tab)}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}
