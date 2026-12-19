import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  SaveVenueCameraSourceInput,
  VenueCameraNetwork,
  VenueCameraSettingsInput,
  VenueCameraSource,
  VenueCameraStatus,
  VenueCountingLine,
  VenueCountingLineInput,
  VenueTableZone,
  VenueTableZoneInput,
} from '@duncit/gql-types';

/**
 * Venue Smart's cameras, as the owner sets them up: the Venue Studio app's
 * operations and fields. A network camera is only an address on the venue's
 * own network: its username and password stay on the phone that opens it, and
 * nothing here can carry one.
 */

export type CameraRow = Pick<VenueCameraSource, 'id' | 'name' | 'kind' | 'purpose' | 'status' | 'last_heartbeat_at'> & {
  counting_line?: Pick<VenueCountingLine, 'in_side'> | null;
  table_zones: Pick<VenueTableZone, 'table_id'>[];
};

export type CameraDetail = Pick<
  VenueCameraSource,
  'id' | 'venue_id' | 'name' | 'area' | 'kind' | 'purpose' | 'status' | 'is_primary' | 'last_heartbeat_at' | 'capture_device_id' | 'processor_device_id' | 'counter_device_id' | 'network' | 'settings'
> & {
  counting_line?: Pick<VenueCountingLine, 'x1' | 'y1' | 'x2' | 'y2' | 'in_side'> | null;
  table_zones: Pick<VenueTableZone, 'table_id' | 'table_label' | 'polygon' | 'occupied_after_sec' | 'vacant_after_sec'>[];
};

type IdVars = { id: string };

const CAMERA_DETAIL = gql`
  fragment VenueSmartCameraDetail on VenueCameraSource {
    id
    venue_id
    name
    area
    kind
    purpose
    status
    is_primary
    last_heartbeat_at
    capture_device_id
    processor_device_id
    counter_device_id
    network {
      host
      port
      path
      onvif_port
      channel
      recorder_name
      profile
      codec
      width
      height
      fps
    }
    counting_line {
      x1
      y1
      x2
      y2
      in_side
    }
    table_zones {
      table_id
      table_label
      polygon {
        x
        y
      }
      occupied_after_sec
      vacant_after_sec
    }
    settings {
      fps
      save_clips
      microphone
      auto_reconnect
      sync_counts_only
    }
  }
`;

export const WEB_CAMERAS: TypedDocumentNode<{ venueCameraSources: { sources: CameraRow[] } }, { venue_id: string }> = gql`
  query VenueSmartCameras($venue_id: ID!) {
    venueCameraSources(venue_id: $venue_id) {
      sources {
        id
        name
        kind
        purpose
        status
        last_heartbeat_at
        counting_line {
          in_side
        }
        table_zones {
          table_id
        }
      }
    }
  }
`;

/** Which recorder channels already have a camera, read before adding several so none is added twice. */
export const WEB_RECORDER_CHANNELS: TypedDocumentNode<
  { venueCameraSources: { sources: { id: string; network?: Pick<VenueCameraNetwork, 'host' | 'channel'> | null }[] } },
  { venue_id: string }
> = gql`
  query VenueSmartRecorderChannels($venue_id: ID!) {
    venueCameraSources(venue_id: $venue_id) {
      sources {
        id
        network {
          host
          channel
        }
      }
    }
  }
`;

export const WEB_CAMERA: TypedDocumentNode<{ venueCameraSource: CameraDetail }, IdVars> = gql`
  query VenueSmartCamera($id: ID!) {
    venueCameraSource(id: $id) {
      ...VenueSmartCameraDetail
    }
  }
  ${CAMERA_DETAIL}
`;

/** Adds a camera (no id) or changes one. Never a username or a password. */
export const WEB_SAVE_CAMERA: TypedDocumentNode<{ saveVenueCameraSource: CameraDetail }, { input: SaveVenueCameraSourceInput }> = gql`
  mutation SaveVenueSmartCamera($input: SaveVenueCameraSourceInput!) {
    saveVenueCameraSource(input: $input) {
      ...VenueSmartCameraDetail
    }
  }
  ${CAMERA_DETAIL}
`;

/** Takes a camera away; its counts stay in the reports. */
export const WEB_DELETE_CAMERA: TypedDocumentNode<{ deleteVenueCameraSource: boolean }, IdVars> = gql`
  mutation DeleteVenueSmartCamera($id: ID!) {
    deleteVenueCameraSource(id: $id)
  }
`;

/** Pauses counting (PAUSED) or starts it again (ONLINE). */
export const WEB_SET_CAMERA_STATUS: TypedDocumentNode<{ setVenueCameraStatus: CameraDetail }, IdVars & { status: VenueCameraStatus }> = gql`
  mutation SetVenueSmartCameraStatus($id: ID!, $status: VenueCameraStatus!) {
    setVenueCameraStatus(id: $id, status: $status) {
      ...VenueSmartCameraDetail
    }
  }
  ${CAMERA_DETAIL}
`;

export const WEB_SET_CAMERA_LINE: TypedDocumentNode<{ setVenueCameraLine: CameraDetail }, IdVars & { line: VenueCountingLineInput | null }> = gql`
  mutation SetVenueSmartCameraLine($id: ID!, $line: VenueCountingLineInput) {
    setVenueCameraLine(id: $id, line: $line) {
      ...VenueSmartCameraDetail
    }
  }
  ${CAMERA_DETAIL}
`;

export const WEB_SET_TABLE_ZONES: TypedDocumentNode<{ setVenueTableZones: CameraDetail }, IdVars & { zones: VenueTableZoneInput[] }> = gql`
  mutation SetVenueSmartTableZones($id: ID!, $zones: [VenueTableZoneInput!]!) {
    setVenueTableZones(id: $id, zones: $zones) {
      ...VenueSmartCameraDetail
    }
  }
  ${CAMERA_DETAIL}
`;

export const WEB_SET_CAMERA_SETTINGS: TypedDocumentNode<{ setVenueCameraSettings: CameraDetail }, IdVars & { settings: VenueCameraSettingsInput }> = gql`
  mutation SetVenueSmartCameraSettings($id: ID!, $settings: VenueCameraSettingsInput!) {
    setVenueCameraSettings(id: $id, settings: $settings) {
      ...VenueSmartCameraDetail
    }
  }
  ${CAMERA_DETAIL}
`;

/** Frees the camera's counter from whichever device holds it, so another one can take over. */
export const WEB_RELEASE_COUNTER: TypedDocumentNode<{ releaseVenueCameraCounter: boolean }, IdVars> = gql`
  mutation ReleaseVenueSmartCameraCounter($id: ID!) {
    releaseVenueCameraCounter(id: $id)
  }
`;

/** The venue's tables, by label only: what the table-zone editor picks from. */
export const WEB_ZONE_TABLES: TypedDocumentNode<{ venueTables: { tables: { id: string; label: string }[] } }, { venue_id: string }> = gql`
  query VenueSmartZoneTables($venue_id: ID!) {
    venueTables(venue_id: $venue_id) {
      tables {
        id
        label
      }
    }
  }
`;
