export const venueCameraTypeDefs = /* GraphQL */ `
  "How a camera is reached. Nothing here signs in: a network camera's username and password stay on the phone that opens it."
  enum VenueCameraKind {
    "The phone's own camera."
    PHONE
    IP
    RTSP
    "One channel of a network video recorder."
    NVR_CHANNEL
  }

  "The camera list's tabs."
  enum VenueCameraKindFilter {
    ALL
    PHONE
    "IP, RTSP and recorder channels."
    IP
  }

  "What the camera watches."
  enum VenueCameraPurpose {
    "A doorway: people in and out at a counting line."
    ENTRY
    "Tables: whether each watched table is occupied."
    TABLES
  }

  enum VenueCameraStatus {
    ONLINE
    OFFLINE
    PAUSED
    LOST
  }

  enum VenueCameraCodec {
    H264
    H265
    MJPEG
  }

  enum VenueCountingLineSide {
    LEFT
    RIGHT
  }

  enum VenueFootfallDirection {
    IN
    OUT
  }

  "What happened to one occupancy update."
  enum VenueOccupancyOutcome {
    APPLIED
    "The table already had that status."
    UNCHANGED
    "Older than the table's last change; ignored."
    STALE
    "Staff set the table to cleaning or reserved; a camera leaves it alone."
    STAFF_HOLD
    NOT_FOUND
  }

  "Where a network camera is on the venue's own network. Never a username or a password."
  type VenueCameraNetwork {
    "A private LAN address or a local host name."
    host: String!
    port: Int!
    "The stream path, e.g. /stream1."
    path: String!
    onvif_port: Int
    channel: Int
    recorder_name: String!
    profile: String!
    codec: VenueCameraCodec
    width: Int
    height: Int
    fps: Int
  }

  "The doorway's counting line, in fractions of the picture (0 to 1)."
  type VenueCountingLine {
    x1: Float!
    y1: Float!
    x2: Float!
    y2: Float!
    "The side of the line that is inside the venue."
    in_side: VenueCountingLineSide!
  }

  "A corner of a zone, in fractions of the picture (0 to 1)."
  type VenueZonePoint {
    x: Float!
    y: Float!
  }

  "One table a camera watches."
  type VenueTableZone {
    table_id: ID!
    table_label: String!
    "3 to 12 corners."
    polygon: [VenueZonePoint!]!
    "Seconds a table must look occupied before it counts as taken."
    occupied_after_sec: Int!
    "Seconds a table must look empty before it counts as free."
    vacant_after_sec: Int!
  }

  "How a camera's AI runs on the phone."
  type VenueCameraSettings {
    "5, 10 or 15."
    fps: Int!
    "Clips stay on the phone; they are never sent to Duncit."
    save_clips: Boolean!
    microphone: Boolean!
    auto_reconnect: Boolean!
    "Only counts and table status are saved at Duncit. Live viewing has its own setting (venueLiveSettings)."
    sync_counts_only: Boolean!
  }

  "A camera a venue's on-device AI watches."
  type VenueCameraSource {
    id: ID!
    venue_id: ID!
    name: String!
    area: String!
    kind: VenueCameraKind!
    purpose: VenueCameraPurpose!
    "The phone that films (phone cameras)."
    capture_device_id: ID
    "The device that runs the AI for this camera."
    processor_device_id: ID
    "Null for a phone camera."
    network: VenueCameraNetwork
    counting_line: VenueCountingLine
    "The area's main entry camera: the one footfall totals count."
    is_primary: Boolean!
    table_zones: [VenueTableZone!]!
    settings: VenueCameraSettings!
    "ONLINE only while a phone holds its counter: a camera whose phone went silent reads OFFLINE within two minutes."
    status: VenueCameraStatus!
    last_heartbeat_at: String
    "The device counting this camera right now; null when nobody is."
    counter_device_id: ID
    counter_until: String
    created_at: String!
  }

  type VenueCameraCounts {
    all: Int!
    phones: Int!
    ip: Int!
  }

  type VenueCameraSourceList {
    sources: [VenueCameraSource!]!
    "A count for each tab."
    counts: VenueCameraCounts!
  }

  "A doorway batch's answer."
  type VenueFootfallReceipt {
    "False when this batch had already been counted."
    accepted: Boolean!
    duplicate: Boolean!
    in: Int!
    out: Int!
  }

  type VenueFootfallHour {
    "The start of the hour in the time zone asked for, written as ISO 8601 UTC."
    hour: String!
    "The hour of day in the time zone asked for, 0 to 23."
    local_hour: Int!
    in: Int!
    out: Int!
  }

  "A stretch when a camera's stream was down: counts there may be short."
  type VenueStreamGap {
    source_id: ID!
    from: String!
    to: String!
  }

  "Footfall over a range."
  type VenueFootfall {
    total_in: Int!
    total_out: Int!
    "Today's in minus out, never below 0."
    inside_now: Int!
    hourly: [VenueFootfallHour!]!
    "The hour with the most people in; null with no counts."
    peak_hour: VenueFootfallHour
    gaps: [VenueStreamGap!]!
    "True when a stream gap overlaps the range."
    stale: Boolean!
    time_zone: String!
    "The cameras counted: the one asked for, else the primary entry cameras."
    source_ids: [ID!]!
  }

  "What happened to one table of an occupancy report."
  type VenueOccupancyResult {
    table_id: ID!
    outcome: VenueOccupancyOutcome!
    status: VenueTableStatus
  }

  "Seating over a range."
  type VenueFloorStats {
    "Rounded minutes; null when no stay ended in the range."
    average_stay_minutes: Int
    "Stays that ended in the range."
    visits: Int!
    tables_in_use: Int!
    total_tables: Int!
  }

  input VenueCameraNetworkInput {
    "A private LAN address (10.x, 172.16-31.x, 192.168.x) or a local host name. No username or password."
    host: String!
    "Defaults to 554."
    port: Int
    "Starts with /. No username or password."
    path: String
    onvif_port: Int
    "Required for a recorder channel; 1 to 256."
    channel: Int
    recorder_name: String
    profile: String
    codec: VenueCameraCodec
    width: Int
    height: Int
    fps: Int
  }

  input SaveVenueCameraSourceInput {
    "Omit to add a camera."
    id: ID
    venue_id: ID!
    "1 to 60 characters."
    name: String!
    "Up to 60 characters, e.g. Main door."
    area: String
    kind: VenueCameraKind!
    purpose: VenueCameraPurpose!
    "Required for a phone camera: a camera phone paired with the venue."
    capture_device_id: ID
    "A camera phone or AI processor paired with the venue; defaults to the capture phone."
    processor_device_id: ID
    "Required for a network camera; must be empty for a phone camera."
    network: VenueCameraNetworkInput
    "Make it the area's main entry camera (takes that from any other)."
    is_primary: Boolean
  }

  input VenueCountingLineInput {
    x1: Float!
    y1: Float!
    x2: Float!
    y2: Float!
    in_side: VenueCountingLineSide!
  }

  input VenueZonePointInput {
    x: Float!
    y: Float!
  }

  input VenueTableZoneInput {
    table_id: ID!
    polygon: [VenueZonePointInput!]!
    "5 to 600; defaults to 30."
    occupied_after_sec: Int
    "10 to 1800; defaults to 120."
    vacant_after_sec: Int
  }

  input VenueCameraSettingsInput {
    "5, 10 or 15."
    fps: Int!
    save_clips: Boolean
    microphone: Boolean
    auto_reconnect: Boolean
    sync_counts_only: Boolean
  }

  input VenueFootfallEventInput {
    "ISO 8601; at most a week old."
    at: String!
    direction: VenueFootfallDirection!
  }

  input VenueOccupancyUpdateInput {
    table_id: ID!
    occupied: Boolean!
    "ISO 8601, the phone's own time of the change."
    at: String!
  }

  extend type Query {
    "Venue owner, a manager device, or a camera device (its own cameras only): the venue's cameras, by tab, with counts."
    venueCameraSources(venue_id: ID!, kind: VenueCameraKindFilter, deviceSession: String): VenueCameraSourceList!
    "Venue owner, a manager device, or the camera device that runs it: one camera."
    venueCameraSource(id: ID!, deviceSession: String): VenueCameraSource!
    "Venue owner or a manager device: people in and out over a range, by hour, with people inside now and the busiest hour. tz defaults to the admin's zone."
    venueFootfall(venue_id: ID!, source_id: ID, from: String!, to: String!, tz: String, deviceSession: String): VenueFootfall!
    "Venue owner or a manager device: average stay and tables in use."
    venueFloorStats(venue_id: ID!, from: String!, to: String!, deviceSession: String): VenueFloorStats!
  }

  extend type Mutation {
    "Venue owner or a manager device: add a camera (no id) or change one. No username or password is ever accepted."
    saveVenueCameraSource(input: SaveVenueCameraSourceInput!, deviceSession: String): VenueCameraSource!
    "Venue owner or a manager device: take a camera away. Its counts stay in the reports."
    deleteVenueCameraSource(id: ID!, deviceSession: String): Boolean!
    "Venue owner or a manager device: an entry camera's counting line, or null to remove it."
    setVenueCameraLine(id: ID!, line: VenueCountingLineInput, deviceSession: String): VenueCameraSource!
    "Venue owner or a manager device: the tables a table camera watches."
    setVenueTableZones(id: ID!, zones: [VenueTableZoneInput!]!, deviceSession: String): VenueCameraSource!
    "Venue owner or a manager device: how a camera's AI runs."
    setVenueCameraSettings(id: ID!, settings: VenueCameraSettingsInput!, deviceSession: String): VenueCameraSource!
    "Pause or resume a camera (owner or manager device); or the camera device reporting its stream ONLINE, OFFLINE or LOST."
    setVenueCameraStatus(id: ID!, status: VenueCameraStatus!, deviceSession: String): VenueCameraSource!
    "A camera device: take or renew the counter of a camera. One device counts a camera at a time."
    claimVenueCameraCounter(id: ID!, deviceSession: String!): VenueCameraSource!
    "A camera device gives its counter back; the owner or a manager device frees it from whoever holds it."
    releaseVenueCameraCounter(id: ID!, deviceSession: String): Boolean!
    "A camera device holding the counter: a batch of doorway counts. A batch sent twice counts once."
    recordVenueFootfall(deviceSession: String!, source_id: ID!, batch_id: String!, events: [VenueFootfallEventInput!]!): VenueFootfallReceipt!
    "A camera device holding the counter: its stream was down from → to."
    reportVenueStreamGap(deviceSession: String!, source_id: ID!, from: String!, to: String!): Boolean!
    "A table camera device holding the counter: tables that became occupied or empty."
    reportVenueTableOccupancy(deviceSession: String!, source_id: ID!, updates: [VenueOccupancyUpdateInput!]!): [VenueOccupancyResult!]!
  }
`;
