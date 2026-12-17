import { gql } from '@/generated/graphql';

/**
 * Venue Smart's paired phones and tablets, as the owner manages them. Only
 * what the list shows: a device's session is never sent back after pairing,
 * and nothing here asks for one.
 */
export const VenueSmartDevicesDocument = gql(`
  query VenueSmartDevices($venue_id: ID!) {
    venueDevices(venue_id: $venue_id) {
      management {
        ...VenueSmartDeviceRow
      }
      local_ai {
        ...VenueSmartDeviceRow
      }
    }
  }

  fragment VenueSmartDeviceRow on VenueDevice {
    id
    name
    role
    online
    last_seen_at
  }
`);

/** A fresh six-digit code that pairs one more device for one role; it works for five minutes. */
export const CreateVenueSmartPairingCodeDocument = gql(`
  mutation CreateVenueSmartPairingCode($input: CreateVenuePairingCodeInput!) {
    createVenuePairingCode(input: $input) {
      code
      expires_at
    }
  }
`);

export const RenameVenueSmartDeviceDocument = gql(`
  mutation RenameVenueSmartDevice($device_id: ID!, $name: String!) {
    renameVenueDevice(device_id: $device_id, name: $name) {
      ...VenueSmartDeviceRow
    }
  }
`);

export const SetVenueSmartDeviceRoleDocument = gql(`
  mutation SetVenueSmartDeviceRole($device_id: ID!, $role: VenueDeviceRole!) {
    setVenueDeviceRole(device_id: $device_id, role: $role) {
      ...VenueSmartDeviceRow
    }
  }
`);

/** Signs a device out for good; it must be paired again. */
export const RevokeVenueSmartDeviceDocument = gql(`
  mutation RevokeVenueSmartDevice($device_id: ID!) {
    revokeVenueDevice(device_id: $device_id) {
      id
    }
  }
`);
