import { Linking } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { PermissionView } from '../session/useCountingSession';

/**
 * The camera permission, asked in plain words: "Allow camera" while the phone
 * can still ask, else the way to the phone's settings (it was refused before).
 */
export function PermissionNote({
  permission,
  request,
}: Readonly<{ permission: Exclude<PermissionView, 'granted'>; request: () => Promise<boolean> }>) {
  const { t } = useStudioCopy();
  const asking = permission === 'asking';
  // A refusal needs no handling here: the permission then reads as blocked and this note says so.
  const act = () => fireAndForget(asking ? request() : Linking.openSettings());
  return (
    <EmptyState
      testID="venue-smart-runtime-permission"
      icon="photo-camera"
      title={t('venueSmartCameras.runtime.permission.title')}
      hint={t(
        asking
          ? 'venueSmartCameras.runtime.permission.hint'
          : 'venueSmartCameras.runtime.permission.blockedHint',
      )}
      actionLabel={t(
        asking
          ? 'venueSmartCameras.runtime.permission.allow'
          : 'venueSmartCameras.runtime.permission.settings',
      )}
      onAction={act}
      actionTestID="venue-smart-runtime-permission-action"
    />
  );
}
