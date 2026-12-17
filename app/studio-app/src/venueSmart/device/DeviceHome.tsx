import { StudioTabs } from '@studio/navigation/StudioTabs';

import { useDeviceHeartbeat } from './useDeviceHeartbeat';

/** A paired device's home: its job's tabs, with the heartbeat running underneath. */
export function DeviceHome() {
  useDeviceHeartbeat();
  return <StudioTabs />;
}
