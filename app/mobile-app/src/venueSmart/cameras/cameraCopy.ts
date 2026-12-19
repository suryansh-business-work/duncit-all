import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import type { AddVenueCameraValues } from '@duncit/forms/schemas';
import {
  inVenueSmartOrder,
  venueAddCameraKinds,
  venueCameraPurposes,
  venueCameraShownStatus,
  VENUE_CAMERA_KIND_COPY,
  VENUE_CAMERA_PURPOSE_COPY,
  VENUE_CAMERA_STATUS_COPY,
  type VenueAddCameraKind,
  type VenueSmartChoiceCopy,
  type VenueSmartFlagKey,
  type VenueSmartShownStatus,
} from '@duncit/utils';

import {
  VenueCameraKind,
  VenueCameraPurpose,
  VenueCameraStatus,
} from '@/generated/graphql/graphql';

import type { ChoiceRowOption } from '../devices/ChoiceRows';
import type { CameraSignInValues } from './cameraSignIn.types';
import type { CameraListItem } from './useCameras';

type IconName = ComponentProps<typeof MaterialIcons>['name'];
type T = (key: string) => string;
type IsOn = (flag: VenueSmartFlagKey) => boolean;

/** A camera's state in plain words (the shared keys), with its icon and the ink it is drawn in. */
export interface CameraStatusCopy extends VenueSmartChoiceCopy {
  icon: IconName;
  color: '$success' | '$muted' | '$danger' | '$warning';
}

const CAMERA_STATUS_COPY: Readonly<
  Record<VenueSmartShownStatus<VenueCameraStatus>, CameraStatusCopy>
> = {
  [VenueCameraStatus.Online]: {
    ...VENUE_CAMERA_STATUS_COPY.ONLINE,
    icon: 'videocam',
    color: '$success',
  },
  [VenueCameraStatus.Paused]: {
    ...VENUE_CAMERA_STATUS_COPY.PAUSED,
    icon: 'pause-circle-outline',
    color: '$muted',
  },
  [VenueCameraStatus.Offline]: {
    ...VENUE_CAMERA_STATUS_COPY.OFFLINE,
    icon: 'wifi-off',
    color: '$danger',
  },
  [VenueCameraStatus.Lost]: {
    ...VENUE_CAMERA_STATUS_COPY.LOST,
    icon: 'videocam-off',
    color: '$warning',
  },
  SETUP: { ...VENUE_CAMERA_STATUS_COPY.SETUP, icon: 'gesture', color: '$warning' },
  STARTING: { ...VENUE_CAMERA_STATUS_COPY.STARTING, icon: 'hourglass-empty', color: '$warning' },
};

/** What a camera's state is read from. */
export type StatusCamera = Omit<CameraListItem, 'id' | 'name' | 'kind'>;

/** How a camera is doing, as the owner reads it (a camera without its line or boxes says so). */
export const cameraStatusCopy = (camera: StatusCamera): CameraStatusCopy =>
  CAMERA_STATUS_COPY[venueCameraShownStatus(camera)];

/** What the add flow's first step offers, as this app's own values. */
export type AddCameraKind = VenueAddCameraKind<VenueCameraKind>;

/**
 * The add-a-camera form (@duncit/forms/schemas) with this app's own kind and
 * purpose values, plus the sign-in that only ever stays on the phone.
 */
export type AddCameraValues = AddVenueCameraValues<VenueCameraKind, VenueCameraPurpose> &
  CameraSignInValues;

/** What an unpicked kind and purpose are sent as: a door phone. */
export const CAMERA_INPUT_DEFAULTS = {
  phone: VenueCameraKind.Phone,
  entry: VenueCameraPurpose.Entry,
} as const;

const KIND_ICON: Readonly<Record<AddCameraKind, IconName>> = {
  THIS_PHONE: 'smartphone',
  [VenueCameraKind.Phone]: 'phone-android',
  [VenueCameraKind.Ip]: 'videocam',
  [VenueCameraKind.Rtsp]: 'settings-input-antenna',
  [VenueCameraKind.NvrChannel]: 'dvr',
};

const APP_KINDS: readonly AddCameraKind[] = ['THIS_PHONE', ...Object.values(VenueCameraKind)];

const PURPOSE_ICON: Readonly<Record<VenueCameraPurpose, IconName>> = {
  [VenueCameraPurpose.Entry]: 'door-front',
  [VenueCameraPurpose.Tables]: 'table-restaurant',
};

const asOption = <V extends string>(
  t: T,
  value: V,
  copy: VenueSmartChoiceCopy,
  icon: IconName,
): ChoiceRowOption<V> => ({ value, label: t(copy.labelKey), hint: t(copy.hintKey), icon });

/** The step-one rows: only kinds whose flag is on. "This phone" is a phone camera too. */
export const kindOptions = (t: T, isOn: IsOn): ChoiceRowOption<AddCameraKind>[] =>
  inVenueSmartOrder(APP_KINDS, venueAddCameraKinds(isOn)).map((kind) =>
    asOption(t, kind, VENUE_CAMERA_KIND_COPY[kind], KIND_ICON[kind]),
  );

/** The step-two rows: a door (counts people) or tables, each only while its counting is on. */
export const purposeOptions = (t: T, isOn: IsOn): ChoiceRowOption<VenueCameraPurpose>[] =>
  inVenueSmartOrder(Object.values(VenueCameraPurpose), venueCameraPurposes(isOn)).map((purpose) =>
    asOption(t, purpose, VENUE_CAMERA_PURPOSE_COPY[purpose], PURPOSE_ICON[purpose]),
  );
