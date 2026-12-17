import { gql, type TypedDocumentNode } from '@apollo/client';
import type { CreateVenuePairingCodeInput, VenueDevice, VenueDeviceRole, VenuePairingCode } from '@duncit/gql-types';

/**
 * Venue Smart's paired phones and tablets, as the owner manages them: the
 * Venue Studio app's operations and fields. A device's session is never sent
 * back after pairing, and nothing here asks for one.
 */

export type SmartDevice = Pick<VenueDevice, 'id' | 'name' | 'role' | 'online' | 'last_seen_at'>;
export type PairingCode = Pick<VenuePairingCode, 'code' | 'expires_at' | 'qr_data_url'>;

export interface DevicesData {
  venueDevices: { management: SmartDevice[]; local_ai: SmartDevice[] };
}

type DeviceVars = { device_id: string };

const DEVICE_ROW = gql`
  fragment VenueSmartDeviceRow on VenueDevice {
    id
    name
    role
    online
    last_seen_at
  }
`;

export const WEB_DEVICES: TypedDocumentNode<DevicesData, { venue_id: string }> = gql`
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
  ${DEVICE_ROW}
`;

/** A fresh six-digit code (and its QR) that pairs one more device for one role; it works for five minutes. */
export const WEB_CREATE_PAIRING_CODE: TypedDocumentNode<{ createVenuePairingCode: PairingCode }, { input: CreateVenuePairingCodeInput }> = gql`
  mutation CreateVenueSmartPairingCode($input: CreateVenuePairingCodeInput!) {
    createVenuePairingCode(input: $input) {
      code
      expires_at
      qr_data_url
    }
  }
`;

export const WEB_RENAME_DEVICE: TypedDocumentNode<{ renameVenueDevice: SmartDevice }, DeviceVars & { name: string }> = gql`
  mutation RenameVenueSmartDevice($device_id: ID!, $name: String!) {
    renameVenueDevice(device_id: $device_id, name: $name) {
      ...VenueSmartDeviceRow
    }
  }
  ${DEVICE_ROW}
`;

export const WEB_SET_DEVICE_ROLE: TypedDocumentNode<{ setVenueDeviceRole: SmartDevice }, DeviceVars & { role: VenueDeviceRole }> = gql`
  mutation SetVenueSmartDeviceRole($device_id: ID!, $role: VenueDeviceRole!) {
    setVenueDeviceRole(device_id: $device_id, role: $role) {
      ...VenueSmartDeviceRow
    }
  }
  ${DEVICE_ROW}
`;

/** Signs a device out for good; it must be paired again. */
export const WEB_REVOKE_DEVICE: TypedDocumentNode<{ revokeVenueDevice: { id: string } }, DeviceVars> = gql`
  mutation RevokeVenueSmartDevice($device_id: ID!) {
    revokeVenueDevice(device_id: $device_id) {
      id
    }
  }
`;
