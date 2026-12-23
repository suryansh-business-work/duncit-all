import { XStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import type { NearbyMap } from '@/features/nearby/nearbyTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { WebButton } from '../strategic/StrategicLinks';

interface Props {
  map: NearbyMap;
  /** Whether the address form is open. */
  finding: boolean;
  refreshing: boolean;
  onChange: () => void;
  onRefresh: () => void;
  onSheet: (sheet: 'pdf' | 'shortlists') => void;
}

/** What can be done with the list: change its address, make it again, read a PDF, open the shortlists. */
export function NearbyToolbar({
  map,
  finding,
  refreshing,
  onChange,
  onRefresh,
  onSheet,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const manage = map.can_manage;
  const made = map.status === 'READY';
  return (
    <XStack gap="$2" flexWrap="wrap">
      {manage && map.status !== 'NEVER' ? (
        <DuncitButton
          label={t('strategic.nearby.centre.change')}
          size="sm"
          onPress={onChange}
          testID="nearby-change"
        />
      ) : null}
      {manage && made ? (
        <DuncitButton
          label={t('strategic.nearby.refresh')}
          size="sm"
          variant="outline"
          loading={refreshing}
          onPress={onRefresh}
          testID="nearby-refresh"
        />
      ) : null}
      {manage ? (
        <DuncitButton
          label={t('strategic.nearby.pdf.import')}
          size="sm"
          variant="outline"
          onPress={() => onSheet('pdf')}
          testID="nearby-import"
        />
      ) : null}
      <DuncitButton
        label={t('strategic.nearby.shortlists')}
        size="sm"
        variant="outline"
        onPress={() => onSheet('shortlists')}
        testID="nearby-shortlists"
      />
      <WebButton
        href={map.anchor.onboarding_url}
        label={t('strategic.anchor.openHere')}
        testID="nearby-home"
      />
    </XStack>
  );
}
