import type { KeyMap } from '../shared/labels';

/** What a device is, and what is drawn around its picture. */

export const CATEGORY_KEY: KeyMap = {
  PHONE: 'simulatorAdmin.devices.category.phone',
  TABLET: 'simulatorAdmin.devices.category.tablet',
  FOLDABLE: 'simulatorAdmin.devices.category.foldable',
  DESKTOP: 'simulatorAdmin.devices.category.desktop',
  CUSTOM: 'simulatorAdmin.devices.category.custom',
};

export const FRAME_KEY: KeyMap = {
  NONE: 'simulatorAdmin.devices.frame.none',
  PHONE_ISLAND: 'simulatorAdmin.devices.frame.phoneIsland',
  PHONE_NOTCH: 'simulatorAdmin.devices.frame.phoneNotch',
  PHONE_PUNCH: 'simulatorAdmin.devices.frame.phonePunch',
  PHONE_CLASSIC: 'simulatorAdmin.devices.frame.phoneClassic',
  FOLDABLE: 'simulatorAdmin.devices.frame.foldable',
  TABLET: 'simulatorAdmin.devices.frame.tablet',
  LAPTOP: 'simulatorAdmin.devices.frame.laptop',
  MONITOR: 'simulatorAdmin.devices.frame.monitor',
};
