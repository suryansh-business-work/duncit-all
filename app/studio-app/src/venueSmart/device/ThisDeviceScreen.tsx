import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { Reveal } from '@/animations/Reveal';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { useDeviceSessionStore } from './deviceSession.store';
import { DeviceFacts } from './DeviceFacts';
import { DeviceTabFrame } from './DeviceTabFrame';

/**
 * Every device's "This device" tab: what it is paired to and whether it is
 * online, and "Unpair this device". Unpairing only forgets the session on
 * this phone; removing the device is the owner's call on their Devices screen.
 */
export function ThisDeviceScreen() {
  const { t } = useStudioCopy();
  const session = useDeviceSessionStore((s) => s.session);
  const [asking, setAsking] = useState(false);
  // The tab exists only while paired; this covers the moment the session goes.
  if (!session) return null;

  const unpair = () => {
    setAsking(false);
    fireAndForget(useDeviceSessionStore.getState().forget(false));
  };

  return (
    <DeviceTabFrame testID="this-device-screen" title={t('venueSmart.device.info.heading')}>
      <Reveal enter={0}>
        <DeviceFacts session={session} />
      </Reveal>
      <Reveal enter={1}>
        <YStack gap={spacing.md}>
          <DuncitButton
            testID="device-unpair"
            label={t('venueSmart.device.info.unpair')}
            variant="outline"
            tone="danger"
            size="lg"
            fullWidth
            onPress={() => setAsking(true)}
          />
          <Text fontSize={14} color="$muted" textAlign="center">
            {t('venueSmart.device.info.unpairHint')}
          </Text>
        </YStack>
      </Reveal>
      <ConfirmDialog
        testID="device-unpair-dialog"
        open={asking}
        destructive
        title={t('venueSmart.device.info.unpairTitle')}
        message={t('venueSmart.device.info.unpairBody', { vars: { venue: session.venueName } })}
        confirmLabel={t('venueSmart.device.info.unpairConfirm')}
        cancelLabel={t('venueSmart.device.info.cancel')}
        onConfirm={unpair}
        onCancel={() => setAsking(false)}
      />
    </DeviceTabFrame>
  );
}
