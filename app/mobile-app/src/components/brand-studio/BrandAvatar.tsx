import { Image } from 'react-native';
import { Text, YStack } from 'tamagui';
import { layout, radii } from '@duncit/auth-tokens';

const SIZE = layout.touchTargetIos;

/** A brand's logo, or its first letter on a soft disc. mWeb twin: brand-studio-shared/BrandAvatar. */
export function BrandAvatar({
  name,
  logoUrl,
}: Readonly<{ name: string; logoUrl: string | null | undefined }>) {
  if (logoUrl) {
    return (
      <Image
        source={{ uri: logoUrl }}
        style={{ width: SIZE, height: SIZE, borderRadius: radii.xs }}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <YStack
      width={SIZE}
      height={SIZE}
      borderRadius={SIZE / 2}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$primarySoft"
    >
      <Text fontSize={16} fontWeight="700" color="$accent">
        {name.charAt(0).toUpperCase()}
      </Text>
    </YStack>
  );
}
