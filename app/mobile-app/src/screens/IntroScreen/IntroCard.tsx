import { Pressable } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { radii } from '@duncit/auth-tokens';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  title: string;
  body: string;
  index: number;
  count: number;
  onSelect: (index: number) => void;
  onStart: () => void;
  onLogin: () => void;
}

/** The words of the slide in view, its place in the set and the two ways on. */
export function IntroCard({
  title,
  body,
  index,
  count,
  onSelect,
  onStart,
  onLogin,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID="intro-card"
      margin={16}
      padding={20}
      gap={12}
      borderRadius={radii.xl}
      backgroundColor="$surface"
    >
      <YStack gap={8} aria-live="polite">
        <Text role="heading" textAlign="center" fontSize={22} fontWeight="800" color="$color">
          {title}
        </Text>
        <Text textAlign="center" fontSize={14} color="$muted">
          {body}
        </Text>
      </YStack>
      <XStack justifyContent="center" gap={4}>
        {Array.from({ length: count }, (_, dot) => (
          <Pressable
            key={dot}
            testID={`intro-dot-${dot}`}
            accessibilityRole="button"
            accessibilityLabel={t('mweb.intro.slideOf', {
              vars: { current: dot + 1, total: count },
            })}
            accessibilityState={{ selected: dot === index }}
            onPress={() => onSelect(dot)}
            hitSlop={8}
          >
            <YStack paddingVertical={8} paddingHorizontal={4}>
              <YStack
                width={dot === index ? 24 : 8}
                height={8}
                borderRadius={radii.pill}
                backgroundColor={dot === index ? '$primary' : '$inputBorder'}
              />
            </YStack>
          </Pressable>
        ))}
      </XStack>
      <PrimaryButton testID="intro-start" label={t('mweb.intro.getStarted')} onPress={onStart} />
      <XStack justifyContent="center" alignItems="center" gap={4}>
        <Text fontSize={14} color="$muted">
          {t('mweb.intro.alreadyMember')}
        </Text>
        <Text
          testID="intro-login"
          role="link"
          onPress={onLogin}
          pressStyle={PRESS_STYLE.inline}
          paddingVertical={12}
          fontSize={14}
          fontWeight="700"
          color="$accent"
        >
          {t('mweb.intro.logIn')}
        </Text>
      </XStack>
    </YStack>
  );
}
