import { Text, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { FeatureCard, PillCta } from '@/components/ui-standard';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  isHost: boolean;
  /** Admin › Branding's host card picture; without one the text takes the card. */
  imageUrl?: string | null;
  onCreatePod: () => void;
  onBecomeHost: () => void;
}

/**
 * "Host your own pod" as the Home standard's feature card: the title with
 * "pod" in the accent, one line on what it is, the Create Pod pill, and the
 * admin's picture on the right. Hosts go straight to pod creation; everyone
 * else is invited into the Earn hub (the become-host copy). mWeb twin: HostCtaBanner.
 */
export function HostCtaBanner({ isHost, imageUrl, onCreatePod, onBecomeHost }: Readonly<Props>) {
  const { t } = useTranslation();
  const photo = imageUrl?.trim();
  return (
    <FeatureCard
      testID="host-cta-banner"
      tinted
      minHeight={140}
      contentWidth={photo ? '62%' : '100%'}
      media={
        photo ? (
          <AppImage
            testID="host-cta-image"
            source={{ uri: photo }}
            style={{ width: '100%', height: '100%' }}
          />
        ) : undefined
      }
    >
      {isHost ? (
        <Text role="heading" fontSize={23} fontWeight="700" letterSpacing={-0.4} color="$color">
          {t('mweb.home.hostCtaLead')}{' '}
          <Text fontStyle="italic" color="$accent">
            {t('mweb.home.hostCtaAccent')}
          </Text>
        </Text>
      ) : (
        <Text role="heading" fontSize={23} fontWeight="700" letterSpacing={-0.4} color="$color">
          {t('mweb.home.becomeHostCtaTitle')}
        </Text>
      )}
      <Text fontSize={13} lineHeight={18} color="$muted">
        {isHost ? t('mweb.home.hostCtaSubtitle') : t('mweb.home.becomeHostCtaSubtitle')}
      </Text>
      <YStack paddingTop={8}>
        <PillCta
          testID="host-cta-button"
          label={isHost ? t('mweb.home.hostCtaButton') : t('mweb.home.becomeHostCtaButton')}
          onPress={isHost ? onCreatePod : onBecomeHost}
        />
      </YStack>
    </FeatureCard>
  );
}
