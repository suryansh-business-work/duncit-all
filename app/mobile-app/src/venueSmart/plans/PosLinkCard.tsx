import { useState } from 'react';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { planForFlag, VENUE_SMART_FLAGS, venuePosLink } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { POD_WEB_BASE } from '@/utils/pod-format';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';

interface Props {
  venueId: string;
  /** The features of the venue's plan. */
  features: readonly string[];
}

/** The venue's own address for the counter POS in a browser, to copy or send to the counter. */
export function PosLinkCard({ venueId, features }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const link = venuePosLink(POD_WEB_BASE, venueId);
  const [copied, setCopied] = useState(false);
  const action = useVenueSmartAction('posLink', t('venuePlans.posLink.copyFailed'));
  const copy = () =>
    action.run(async () => {
      await Clipboard.setStringAsync(link);
      setCopied(true);
    });
  const share = () => action.run(() => Share.share({ message: link }));
  return (
    <SurfaceCard testID="venue-plan-pos-link" gap={8}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venuePlans.posLink.heading')}
      </Text>
      <Text fontSize={14} color="$muted">
        {t('venuePlans.posLink.body')}
      </Text>
      <Text selectable fontSize={14} color="$color">
        {link}
      </Text>
      <XStack gap={8} flexWrap="wrap">
        <DuncitButton
          testID="venue-plan-pos-copy"
          label={t('venuePlans.posLink.copy')}
          variant="soft"
          tone="neutral"
          icon={<MaterialIcons name="content-copy" size={18} color={color} />}
          onPress={() => void copy()}
        />
        <DuncitButton
          testID="venue-plan-pos-share"
          label={t('venuePlans.posLink.share')}
          variant="outline"
          tone="neutral"
          icon={<MaterialIcons name="ios-share" size={18} color={color} />}
          onPress={() => void share()}
        />
      </XStack>
      {copied ? (
        <Text role="status" fontSize={13} color="$muted">
          {t('venuePlans.posLink.copied')}
        </Text>
      ) : null}
      <ActionError message={action.error} testID="venue-plan-pos-error" />
      {features.includes(VENUE_SMART_FLAGS.POS) ? null : (
        <Text testID="venue-plan-pos-needs" fontSize={13} color="$muted">
          {t('venuePlans.posLink.needsPlan', {
            vars: { plan: t(`venuePlans.plans.${planForFlag(VENUE_SMART_FLAGS.POS)}.name`) },
          })}
        </Text>
      )}
    </SurfaceCard>
  );
}
