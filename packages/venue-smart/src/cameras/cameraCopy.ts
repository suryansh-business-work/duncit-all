import type { VenueCameraKind, VenueCameraPurpose, VenueCameraStatus } from '@duncit/gql-types';
import {
  venueAddCameraKinds,
  venueCameraPurposes,
  VENUE_CAMERA_KIND_COPY,
  VENUE_CAMERA_PURPOSE_COPY,
  type VenueSmartFlagKey,
  type VenueSmartShownStatus,
} from '@duncit/utils';
import type { FloorT } from '../common/copy';

type IsOn = (flag: VenueSmartFlagKey) => boolean;

/** The theme palette each camera state is drawn in, as the app colours it. */
export const CAMERA_STATUS_TONE: Readonly<Record<VenueSmartShownStatus<VenueCameraStatus>, 'success' | 'default' | 'error' | 'warning'>> = {
  ONLINE: 'success',
  PAUSED: 'default',
  OFFLINE: 'error',
  LOST: 'warning',
  SETUP: 'warning',
  STARTING: 'warning',
};

export interface ChoiceOption<V extends string> {
  value: V;
  label: string;
  hint: string;
}

/**
 * Step one's kinds, only those whose flag is on. "This phone" is left out on
 * the web: a phone becomes a camera from Venue Studio on that phone, and then
 * shows up here as Another phone.
 */
export const webKindOptions = (t: FloorT, isOn: IsOn): ChoiceOption<VenueCameraKind>[] =>
  venueAddCameraKinds(isOn).flatMap((kind) =>
    kind === 'THIS_PHONE' ? [] : [{ value: kind, label: t(VENUE_CAMERA_KIND_COPY[kind].labelKey), hint: t(VENUE_CAMERA_KIND_COPY[kind].hintKey) }],
  );

/** Step two: a door (counts people) or tables, each only while its counting is on. */
export const webPurposeOptions = (t: FloorT, isOn: IsOn): ChoiceOption<VenueCameraPurpose>[] =>
  venueCameraPurposes(isOn).map((purpose) => ({
    value: purpose,
    label: t(VENUE_CAMERA_PURPOSE_COPY[purpose].labelKey),
    hint: t(VENUE_CAMERA_PURPOSE_COPY[purpose].hintKey),
  }));
