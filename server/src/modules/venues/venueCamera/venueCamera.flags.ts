import { GraphQLError } from 'graphql';
import { assertFeatureEnabled, isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import type { CameraKind } from './venueCamera.constants';

/** A camera's flag depends on its kind: a phone's own camera, or a feed on the venue's network. */
export const cameraKindFlag = (kind: CameraKind): string =>
  kind === 'PHONE' ? VENUE_SMART_FLAG.PHONE_CAMERAS : VENUE_SMART_FLAG.NETWORK_CAMERAS;

export const assertCameraKindEnabled = (kind: CameraKind): Promise<void> => assertFeatureEnabled(cameraKindFlag(kind));

/** The camera list is open while either kind is on. */
export async function assertAnyCameraEnabled(): Promise<void> {
  if (await isFeatureEnabled(VENUE_SMART_FLAG.PHONE_CAMERAS)) return;
  if (await isFeatureEnabled(VENUE_SMART_FLAG.NETWORK_CAMERAS)) return;
  throw new GraphQLError('This feature is currently unavailable.', {
    extensions: { code: 'FEATURE_DISABLED', flag: VENUE_SMART_FLAG.PHONE_CAMERAS },
  });
}
