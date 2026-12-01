import { useState } from 'react';
import { Image } from 'react-native';
import { Text, YStack } from 'tamagui';
import { crmSafeHref } from '@duncit/utils';

/** Up to two initials of a name: "Apoorva Srivastava" → "AS", "Smash Arena Gurgaon" → "SA". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
}

interface Props {
  name: string;
  size?: number;
  /** The person's picture, when there is one; their initials when it is missing or will not load. */
  photo?: string | null;
  testID?: string;
}

/** A round picture or initials badge on the accent wash — decorative, so screen readers skip it. */
export function LeadAvatar({ name, size = 48, photo, testID = 'lead-avatar' }: Readonly<Props>) {
  const [broken, setBroken] = useState<string | null>(null);
  const uri = crmSafeHref(photo ?? '');
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (uri && uri !== broken) {
    return (
      <Image
        source={{ uri }}
        style={round}
        onError={() => setBroken(uri)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID={`${testID}-image`}
      />
    );
  }
  return (
    <YStack
      {...round}
      backgroundColor="$primarySoft"
      alignItems="center"
      justifyContent="center"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`${testID}-initials`}
    >
      <Text color="$onPrimarySoft" fontWeight="800" fontSize={Math.round(size * 0.38)}>
        {initialsOf(name)}
      </Text>
    </YStack>
  );
}
