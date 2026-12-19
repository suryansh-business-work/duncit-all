import { gql } from '@/generated/graphql';

/**
 * Venue Smart's cameras, as the owner sets them up. A network camera is only
 * an address on the venue's own network: its username and password stay on
 * the phone that opens it, and nothing here can carry one.
 */
export const VenueSmartCamerasDocument = gql(`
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
`);

/** Which recorder channels already have a camera, read before adding several so none is added twice. */
export const VenueSmartRecorderChannelsDocument = gql(`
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
`);

/** One camera with everything its page edits; `network` is sent back as it is when the camera is renamed. */
export const VenueSmartCameraDocument = gql(`
  query VenueSmartCamera($id: ID!) {
    venueCameraSource(id: $id) {
      ...VenueSmartCameraDetail
    }
  }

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
`);

/** Adds a camera (no id) or changes one. Never a username or a password. */
export const SaveVenueSmartCameraDocument = gql(`
  mutation SaveVenueSmartCamera($input: SaveVenueCameraSourceInput!) {
    saveVenueCameraSource(input: $input) {
      ...VenueSmartCameraDetail
    }
  }
`);

/** Takes a camera away; its counts stay in the reports. */
export const DeleteVenueSmartCameraDocument = gql(`
  mutation DeleteVenueSmartCamera($id: ID!) {
    deleteVenueCameraSource(id: $id)
  }
`);

/** Pauses counting (PAUSED) or starts it again (ONLINE). */
export const SetVenueSmartCameraStatusDocument = gql(`
  mutation SetVenueSmartCameraStatus($id: ID!, $status: VenueCameraStatus!) {
    setVenueCameraStatus(id: $id, status: $status) {
      ...VenueSmartCameraDetail
    }
  }
`);

export const SetVenueSmartCameraLineDocument = gql(`
  mutation SetVenueSmartCameraLine($id: ID!, $line: VenueCountingLineInput) {
    setVenueCameraLine(id: $id, line: $line) {
      ...VenueSmartCameraDetail
    }
  }
`);

export const SetVenueSmartTableZonesDocument = gql(`
  mutation SetVenueSmartTableZones($id: ID!, $zones: [VenueTableZoneInput!]!) {
    setVenueTableZones(id: $id, zones: $zones) {
      ...VenueSmartCameraDetail
    }
  }
`);

export const SetVenueSmartCameraSettingsDocument = gql(`
  mutation SetVenueSmartCameraSettings($id: ID!, $settings: VenueCameraSettingsInput!) {
    setVenueCameraSettings(id: $id, settings: $settings) {
      ...VenueSmartCameraDetail
    }
  }
`);

/** Frees the camera's counter from whichever device holds it, so another one can take over. */
export const ReleaseVenueSmartCameraCounterDocument = gql(`
  mutation ReleaseVenueSmartCameraCounter($id: ID!) {
    releaseVenueCameraCounter(id: $id)
  }
`);

/** The venue's tables, by label only: what the table-zone editor picks from. */
export const VenueSmartZoneTablesDocument = gql(`
  query VenueSmartZoneTables($venue_id: ID!) {
    venueTables(venue_id: $venue_id) {
      tables {
        id
        label
      }
    }
  }
`);
