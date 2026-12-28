import { Text, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

/** A short titled list: the safety rules, what a connector manages, or what to ask it. */
export function McpBulletList({
  titleKey,
  keys,
}: Readonly<{ titleKey: string; keys: readonly string[] }>) {
  const { t } = useTranslation();
  return (
    <YStack gap={4}>
      <Text role="heading" fontSize={14} fontWeight="700" color="$color">
        {t(titleKey)}
      </Text>
      {keys.map((key) => (
        <Text key={key} fontSize={14} color="$muted">
          {`\u2022 ${t(key)}`}
        </Text>
      ))}
    </YStack>
  );
}
