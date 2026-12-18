import { Platform } from 'react-native';
import { VENUE_DEVICE_ROLES, type VenueDeviceRole } from '@duncit/utils';

import { VenueDevicePlatform, type VenuePairingDeviceInput } from '@/generated/graphql/graphql';

/** The server keeps a model name up to this long (venueDevice.constants DEVICE_MODEL_MAX). */
const MODEL_MAX = 80;

const PLATFORMS: Readonly<Record<string, VenueDevicePlatform>> = {
  android: VenueDevicePlatform.Android,
  ios: VenueDevicePlatform.Ios,
  web: VenueDevicePlatform.Web,
};

/** One text field of React Native's platform constants (their shape differs per platform). */
function constant(constants: object, key: string): string {
  const value: unknown = Reflect.get(constants, key);
  return typeof value === 'string' ? value.trim() : '';
}

/** The hardware in plain words: brand and model on Android, iPhone or iPad on iOS. */
function modelOf(os: string, constants: object): string | null {
  if (os === 'android') {
    const name = [constant(constants, 'Brand'), constant(constants, 'Model')]
      .filter(Boolean)
      .join(' ');
    return name ? name.slice(0, MODEL_MAX) : null;
  }
  if (os === 'ios') return constant(constants, 'interfaceIdiom') === 'pad' ? 'iPad' : 'iPhone';
  return null;
}

/**
 * What this phone tells the venue about itself when it joins: the platform
 * and the model, read from React Native (no extra package). Never the
 * phone's own name, which often carries its owner's name.
 */
export function pairingDevice(
  os: string = Platform.OS,
  constants: object = Platform.constants,
): VenuePairingDeviceInput {
  return { platform: PLATFORMS[os] ?? VenueDevicePlatform.Other, model: modelOf(os, constants) };
}

/** A job the server sent, as the shared role list knows it; null for one this build does not know. */
export const asDeviceRole = (value: string): VenueDeviceRole | null =>
  VENUE_DEVICE_ROLES.find((role) => role === value) ?? null;
