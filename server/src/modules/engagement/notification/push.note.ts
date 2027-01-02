import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';

/** What one phone is told, before any transport words it its own way. No title: nothing is shown. */
export interface DeviceNote {
  title?: string;
  body?: string;
  /** Read by the app: where a tap goes, and what its native code draws or takes down. */
  data: Record<string, string | number | null>;
  /** Notifications sharing a tag replace each other on the device. */
  tag?: string | null;
}

/** One registered phone, as the transports read it. */
export interface DevicePhone {
  token: string;
  platform?: string | null;
  app?: AppBuildApp | null;
  /** The phone's own FCM or APNs token; absent on builds that only registered with Expo. */
  device_token?: string | null;
}

/** What became of one direct send: taken, the token is dead for good, or it failed this time. */
export type DirectResult = 'ok' | 'gone' | 'failed';

export type DirectSender = (phones: readonly DevicePhone[], note: DeviceNote) => Promise<DirectResult[]>;

/** How long FCM and APNs each get to answer one send. */
export const DIRECT_TIMEOUT_MS = 15_000;
