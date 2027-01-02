import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useTranslation } from '@/hooks/useTranslation';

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
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const labelOf = (tab: PillTab<T>) =>
    tab.suffix ? `${t(tab.labelKey)} ${tab.suffix}` : t(tab.labelKey);
  if (underline) {
    return (
      <XStack
        gap={24}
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
              minHeight={48}
              alignItems="center"
              borderBottomWidth={3}
              borderColor={selected ? '$primary' : 'transparent'}
              pressStyle={PRESS_STYLE.inline}
            >
              <Text fontSize={15} fontWeight="600" color={selected ? '$color' : '$muted'}>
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
