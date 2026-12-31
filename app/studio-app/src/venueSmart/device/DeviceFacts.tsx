import { YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { DeviceSession } from './deviceSession';
import { useDeviceSessionStore } from './deviceSession.store';
import { FactRow } from './FactRow';
import { roleCopyOf } from './roleCopy';

/** Online after an answered heartbeat, offline after a missed one, connecting before the first. */
function statusKey(reachable: boolean | null): string {
  if (reachable === null) return 'venueSmart.device.info.connecting';
  return reachable ? 'venueSmart.device.info.online' : 'venueSmart.device.info.offline';
}

function StatusDot({ reachable }: Readonly<{ reachable: boolean | null }>) {
  return (
    <YStack
      testID="device-status-dot"
      width={10}
      height={10}
      borderRadius={5}
      backgroundColor={reachable ? '$success' : '$muted'}
    />
  );
}

/** The venue, the job, the name, whether it is online and its last check-in. */
export function DeviceFacts({ session }: Readonly<{ session: DeviceSession }>) {
  const { t } = useStudioCopy();
  const { formatDateTime } = useDateFormat();
  const reachable = useDeviceSessionStore((s) => s.reachable);
  const lastBeatAt = useDeviceSessionStore((s) => s.lastBeatAt);
  const role = roleCopyOf(session.role);
  return (
    <SurfaceCard testID="device-facts">
      <FactRow
        testID="device-venue"
        icon="storefront"
        label={t('venueSmart.device.info.venue')}
        value={session.venueName}
      />
      <FactRow
        testID="device-job"
        icon={role.icon}
        label={t('venueSmart.device.info.job')}
        value={t(role.labelKey)}
        detail={t(role.hintKey)}
      />
      <FactRow
        testID="device-name"
        icon="badge"
        label={t('venueSmart.device.info.name')}
        value={session.deviceName}
      />
      <FactRow
        testID="device-status"
        icon="wifi"
        label={t('venueSmart.device.info.status')}
        value={t(statusKey(reachable))}
        lead={<StatusDot reachable={reachable} />}
      />
      <FactRow
        testID="device-last-beat"
        icon="schedule"
        label={t('venueSmart.device.info.lastBeat')}
        value={lastBeatAt ? formatDateTime(lastBeatAt) : t('venueSmart.device.info.never')}
      />
    </SurfaceCard>
  );
}
