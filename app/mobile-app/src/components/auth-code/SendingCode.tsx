import { Spinner, Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

import { Skeleton, useLoadingRegion } from '@/components/Skeleton';
import { useTranslation } from '@/hooks/useTranslation';
import { CODE_LENGTH } from './OtpBoxes';

const PLACEHOLDERS = Array.from({ length: CODE_LENGTH }, (_, position) => position);

interface Props {
  /** The number or address the code is going to. */
  destination: string;
  channel: 'EMAIL' | 'PHONE';
}

/** While the code is on its way: where it is going, and the boxes it will fill. */
export function SendingCode({ destination, channel }: Readonly<Props>) {
  const { t } = useTranslation();
  const title = t('mweb.quickAuth.sendingTitle');
  const region = useLoadingRegion(title);
  const bodyKey =
    channel === 'PHONE' ? 'mweb.quickAuth.sendingWhatsapp' : 'mweb.quickAuth.sendingEmail';

  return (
    <YStack testID="sending-code" gap={12} {...region}>
      <Text role="heading" fontSize={18} fontWeight="700" color="$color">
        {title}
      </Text>
      <Text fontSize={14} color="$muted">
        {t(bodyKey, { vars: { destination } })}
      </Text>
      <XStack gap={8}>
        {PLACEHOLDERS.map((position) => (
          <YStack key={position} flex={1}>
            <Skeleton height={56} radius={radii.lg} />
          </YStack>
        ))}
      </XStack>
      <XStack alignItems="center" gap={8}>
        <Spinner size="small" color="$primary" />
        <Text fontSize={13} color="$muted">
          {t('mweb.quickAuth.sendingHint')}
        </Text>
      </XStack>
    </YStack>
  );
}
