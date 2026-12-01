import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationCreateSimulatorDeviceArgs,
  MutationDuplicateSimulatorDeviceArgs,
  MutationSetSimulatorDeviceArchivedArgs,
  MutationUpdateSimulatorDeviceArgs,
  QuerySimulatorDevicesTableArgs,
  SimulatorDevice,
  SimulatorDevicePage,
} from '@duncit/gql-types';

export type DeviceRow = Omit<SimulatorDevice, '__typename'>;

type DevicePage = Pick<SimulatorDevicePage, 'total'> & { rows: DeviceRow[] };

export const DEVICES_TABLE: TypedDocumentNode<{ simulatorDevicesTable: DevicePage }, QuerySimulatorDevicesTableArgs> = gql`
  query TechSimulatorAdminDevicesTable($query: TableQueryInput) {
    simulatorDevicesTable(query: $query) {
      rows {
        id
        key
        name
        vendor
        category
        width
        height
        scale
        capture_width
        capture_height
        browser
        user_agent
        touch
        mobile
        locale
        timezone
        network_profile
        frame
        safe_area_top
        safe_area_bottom
        is_system
        archived
        updated_at
      }
      total
    }
  }
`;

export const CREATE_DEVICE: TypedDocumentNode<{ createSimulatorDevice: Pick<SimulatorDevice, 'id'> }, MutationCreateSimulatorDeviceArgs> = gql`
  mutation TechSimulatorAdminCreateDevice($input: SimulatorDeviceInput!) {
    createSimulatorDevice(input: $input) {
      id
    }
  }
`;

export const UPDATE_DEVICE: TypedDocumentNode<{ updateSimulatorDevice: Pick<SimulatorDevice, 'id'> }, MutationUpdateSimulatorDeviceArgs> = gql`
  mutation TechSimulatorAdminUpdateDevice($id: ID!, $input: SimulatorDeviceInput!) {
    updateSimulatorDevice(id: $id, input: $input) {
      id
    }
  }
`;

export const DUPLICATE_DEVICE: TypedDocumentNode<{ duplicateSimulatorDevice: Pick<SimulatorDevice, 'id'> }, MutationDuplicateSimulatorDeviceArgs> = gql`
  mutation TechSimulatorAdminDuplicateDevice($id: ID!) {
    duplicateSimulatorDevice(id: $id) {
      id
    }
  }
`;

export const SET_DEVICE_ARCHIVED: TypedDocumentNode<
  { setSimulatorDeviceArchived: Pick<SimulatorDevice, 'id'> },
  MutationSetSimulatorDeviceArchivedArgs
> = gql`
  mutation TechSimulatorAdminSetDeviceArchived($id: ID!, $archived: Boolean!) {
    setSimulatorDeviceArchived(id: $id, archived: $archived) {
      id
    }
  }
`;
