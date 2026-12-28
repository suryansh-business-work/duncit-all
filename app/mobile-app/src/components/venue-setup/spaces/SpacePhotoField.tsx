import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { FieldLabel } from '@/components/Field';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useTranslation } from '@/hooks/useTranslation';
import { SpaceThumb } from './SpaceThumb';

interface Props {
  url: string;
  busy: boolean;
  error?: string;
  onPick: () => void;
  onRemove: () => void;
}

/** One photo of the space, from the phone: a stock picture would show hosts a place that is not there. */
export function SpacePhotoField({ url, busy, error, onPick, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={6}>
      <FieldLabel label={t('partners.venueSpaces.photo')} testID="space-photo" />
      <XStack gap={12} alignItems="center">
        <SpaceThumb url={url} table={false} size={64} />
        <XStack gap={8} flex={1} flexWrap="wrap">
          <DuncitButton
            testID="space-photo-pick"
            label={t(url ? 'partners.venueSpaces.photoChange' : 'partners.venueSpaces.photoAdd')}
            variant="outline"
            tone="neutral"
            size="sm"
            loading={busy}
            onPress={onPick}
          />
          {url ? (
            <DuncitButton
              testID="space-photo-remove"
              label={t('partners.venueSpaces.photoRemove')}
              variant="ghost"
              tone="danger"
              size="sm"
              onPress={onRemove}
            />
          ) : null}
        </XStack>
      </XStack>
      <FieldError message={error} testID="space-photo-error" />
      <Text fontSize={12} color="$muted">
        {t('partners.venueSpaces.photoHint')}
      </Text>
    </YStack>
  );
}
