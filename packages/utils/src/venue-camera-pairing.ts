/**
 * "Another phone as a camera" in one step: the owner says what it watches and
 * shows a QR; the phone that scans it joins as that camera, already set up.
 * Shared by the Duncit app, Venue Studio, mWeb and the Partners portal.
 * Framework-free: copy KEYS only.
 */

/** How often the owner's screen looks whether the phone has joined. */
export const VENUE_CAMERA_JOIN_CHECK_MS = 3_000;

/** What such a camera is called until the owner renames it. */
export const VENUE_CAMERA_NAME_KEY: Readonly<Record<'ENTRY' | 'TABLES', string>> = {
  ENTRY: 'venueSmartCameras.cameras.add.names.door',
  TABLES: 'venueSmartCameras.cameras.add.names.tables',
};

/** The name, or the name with the first free number behind it ("Door camera 2") when the venue has one already. */
export function nextVenueCameraName(base: string, cameras: readonly { name: string }[]): string {
  const taken = new Set(cameras.map((camera) => camera.name.trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  let number = 2;
  while (taken.has(`${base} ${number}`.toLowerCase())) number += 1;
  return `${base} ${number}`;
}

/** createVenuePairingCode's input for a phone that becomes this camera. `role` is the surface's own CAMERA value. */
export const venueCameraPairingInput = <R extends string, P extends string>(
  venueId: string,
  role: R,
  camera: { name: string; purpose: P },
) => ({
  venue_id: venueId,
  role,
  device_name: camera.name,
  camera: { name: camera.name, purpose: camera.purpose },
});

/** The camera that was not there when the QR was shown: the phone has joined. */
export const joinedVenueCamera = <C extends { id: string }>(
  before: readonly { id: string }[],
  now: readonly C[],
): C | undefined => now.find((camera) => before.every((known) => known.id !== camera.id));
