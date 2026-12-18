import { logs } from '@duncit/logs';

import { VenueCameraStatus } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { errorCode } from '@/utils/errors';

import { RuntimeCameraStatusDocument, RuntimeReleaseCounterDocument } from '../queries';

/** The stream states a counting phone reports (pausing is the venue's call). */
export type ReportedStatus =
  VenueCameraStatus.Online | VenueCameraStatus.Offline | VenueCameraStatus.Lost;

/**
 * Tells the server how this phone's stream is (the owner's camera list shows
 * it). Best effort: a failure is logged by its code and counting goes on —
 * every count report marks the camera online again anyway.
 */
export async function reportCameraStatus(
  id: string,
  token: string,
  status: ReportedStatus,
): Promise<void> {
  try {
    await graphqlRequest(RuntimeCameraStatusDocument, { id, status, deviceSession: token });
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'cameraStatus', { code: errorCode(error), status });
  }
}

/** Gives the counter back so another phone may count this camera at once (else it frees itself in two minutes). */
export async function releaseCounter(id: string, token: string): Promise<void> {
  try {
    await graphqlRequest(RuntimeReleaseCounterDocument, { id, deviceSession: token });
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'releaseCounter', { code: errorCode(error) });
  }
}
