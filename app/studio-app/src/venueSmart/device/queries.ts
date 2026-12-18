import { gql } from '@/generated/graphql';

/** What a pairing code would join: the venue, the job and the name, to check before joining. */
export const VenueDevicePairingPreviewDocument = gql(`
  query VenueDevicePairingPreview($code: String!) {
    previewVenuePairing(code: $code) {
      venue_id
      venue_name
      location
      role
      device_name
    }
  }
`);

/** Join the venue with the code (single use): answers the session this device keeps. */
export const VenueDeviceAcceptPairingDocument = gql(`
  mutation VenueDeviceAcceptPairing($code: String!, $device: VenuePairingDeviceInput!) {
    acceptVenuePairing(code: $code, device: $device) {
      device_session
      expires_at
      device {
        id
        name
        role
      }
    }
  }
`);

/** Refuse the code: it stops working. */
export const VenueDeviceDeclinePairingDocument = gql(`
  mutation VenueDeviceDeclinePairing($code: String!) {
    declineVenuePairing(code: $code)
  }
`);

/** Say this device is alive: answers its current job and name, and a fresh session in the session's last month. */
export const VenueDeviceHeartbeatDocument = gql(`
  mutation VenueDeviceHeartbeat($deviceSession: String!) {
    heartbeatVenueDevice(deviceSession: $deviceSession) {
      server_time
      device_session
      expires_at
      device {
        id
        name
        role
      }
    }
  }
`);
