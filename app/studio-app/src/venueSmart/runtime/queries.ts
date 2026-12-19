import { gql } from '@/generated/graphql';

/**
 * What a paired camera phone asks and tells the server. Every call carries the
 * phone's own device session (never the owner's sign-in), so the server sees a
 * CAMERA or PROCESSOR device and answers only for the cameras it runs. Nothing
 * here carries a picture, a clip or a camera password: only counts are
 * sent.
 */

/** The cameras this phone films or runs (the server shows a camera device only its own). */
export const RuntimeCamerasDocument = gql(`
  query RuntimeCameras($venue_id: ID!, $deviceSession: String) {
    venueCameraSources(venue_id: $venue_id, kind: PHONE, deviceSession: $deviceSession) {
      sources {
        id
        name
        area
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

/** One camera with what counting needs: its line or zones, its rate, and who counts it now. */
export const RuntimeCameraDocument = gql(`
  query RuntimeCamera($id: ID!, $deviceSession: String) {
    venueCameraSource(id: $id, deviceSession: $deviceSession) {
      id
      name
      area
      kind
      purpose
      status
      counter_device_id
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
      }
    }
  }
`);

/**
 * The network cameras (IP, RTSP, recorder channels) this AI processor runs,
 * each with what counting needs and where it is on the venue's network. The
 * server keeps no username or password: those stay on this phone.
 */
export const RuntimeNetworkCamerasDocument = gql(`
  query RuntimeNetworkCameras($venue_id: ID!, $deviceSession: String) {
    venueCameraSources(venue_id: $venue_id, kind: IP, deviceSession: $deviceSession) {
      sources {
        id
        name
        area
        kind
        purpose
        status
        counter_device_id
        network {
          host
          port
          path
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
        }
      }
    }
  }
`);

/** Takes or renews the counter: one phone counts a camera at a time. */
export const RuntimeClaimCounterDocument = gql(`
  mutation RuntimeClaimCounter($id: ID!, $deviceSession: String!) {
    claimVenueCameraCounter(id: $id, deviceSession: $deviceSession) {
      id
      status
      counter_until
    }
  }
`);

export const RuntimeReleaseCounterDocument = gql(`
  mutation RuntimeReleaseCounter($id: ID!, $deviceSession: String) {
    releaseVenueCameraCounter(id: $id, deviceSession: $deviceSession)
  }
`);

/** The stream's state as this phone sees it: ONLINE, OFFLINE or LOST. */
export const RuntimeCameraStatusDocument = gql(`
  mutation RuntimeCameraStatus($id: ID!, $status: VenueCameraStatus!, $deviceSession: String) {
    setVenueCameraStatus(id: $id, status: $status, deviceSession: $deviceSession) {
      id
      status
    }
  }
`);

/** One named batch of door counts; the same batch sent twice counts once. */
export const RuntimeRecordFootfallDocument = gql(`
  mutation RuntimeRecordFootfall(
    $deviceSession: String!
    $source_id: ID!
    $batch_id: String!
    $events: [VenueFootfallEventInput!]!
  ) {
    recordVenueFootfall(
      deviceSession: $deviceSession
      source_id: $source_id
      batch_id: $batch_id
      events: $events
    ) {
      accepted
      duplicate
    }
  }
`);

export const RuntimeStreamGapDocument = gql(`
  mutation RuntimeStreamGap($deviceSession: String!, $source_id: ID!, $from: String!, $to: String!) {
    reportVenueStreamGap(deviceSession: $deviceSession, source_id: $source_id, from: $from, to: $to)
  }
`);

export const RuntimeTableOccupancyDocument = gql(`
  mutation RuntimeTableOccupancy(
    $deviceSession: String!
    $source_id: ID!
    $updates: [VenueOccupancyUpdateInput!]!
  ) {
    reportVenueTableOccupancy(deviceSession: $deviceSession, source_id: $source_id, updates: $updates) {
      table_id
      outcome
    }
  }
`);
