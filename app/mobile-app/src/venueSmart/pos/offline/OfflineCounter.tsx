import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { NewBillDialog } from '../NewBillDialog';
import { ErrorLine } from '../PosBits';
import type { OfflineSync } from './useOfflineSync';

interface CounterProps {
  venueId: string;
  registerId: string;
}

/** The till while this phone is offline: cash sales only, rung up from the menu kept on the phone. */
export function OfflineCounter({ venueId, registerId }: Readonly<CounterProps>) {
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  const [starting, setStarting] = useState(false);
  return (
    <SurfaceCard testID="pos-offline" gap={14}>
      <XStack alignItems="center" gap={8}>
        <MaterialIcons name="cloud-off" size={20} color={warning} />
        <Text flex={1} fontSize={16} fontWeight="700" color="$color" role="heading">
          {t('venueSmartPos.offline.title')}
        </Text>
      </XStack>
      <Text fontSize={14} color="$muted">
        {t('venueSmartPos.offline.hint')}
      </Text>
      <DuncitButton
        testID="pos-offline-new-sale"
        label={t('venueSmartPos.offline.newSale')}
        size="lg"
        fullWidth
        elevated
        onPress={() => setStarting(true)}
      />
      <NewBillDialog
        open={starting}
        venueId={venueId}
        registerId={registerId}
        offline
        onClose={() => setStarting(false)}
      />
    </SurfaceCard>
  );
}

/** "Sales waiting to sync: N", why the last sync failed, and any sale the server refused. */
export function OfflineNote({ sync }: Readonly<{ sync: OfflineSync }>) {
  const { t } = useTranslation();
  const { refused } = sync.box;
  if (sync.pending === 0 && refused.length === 0) return null;
  return (
    <SurfaceCard testID="pos-offline-note" gap={8}>
      {sync.pending > 0 ? (
        <YStack gap={4}>
          <Text
            testID="pos-offline-waiting"
            fontSize={15}
            fontWeight="600"
            color="$color"
            aria-live="polite"
          >
            {t('venueSmartPos.offline.waiting', { vars: { count: sync.pending } })}
          </Text>
          <ErrorLine testID="pos-offline-problem" message={sync.problem} />
        </YStack>
      ) : null}
      {refused.length > 0 ? (
        <YStack gap={8}>
          {refused.map((sale, index) => (
            <Text
              key={`${sale.local_no}-${index}`}
              testID={`pos-offline-refused-${sale.local_no}`}
              role="alert"
              fontSize={14}
              color="$danger"
            >
              {t('venueSmartPos.offline.refused', {
                vars: { no: sale.local_no, reason: sale.message },
              })}
            </Text>
          ))}
          <DuncitButton
            testID="pos-offline-dismiss"
            label={t('venueSmartPos.offline.dismiss')}
            variant="outline"
            tone="neutral"
            fullWidth
            onPress={sync.dismiss}
          />
        </YStack>
      ) : null}
    </SurfaceCard>
  );
}
