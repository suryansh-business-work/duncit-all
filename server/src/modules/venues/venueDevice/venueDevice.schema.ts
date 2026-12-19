export const venueDeviceTypeDefs = /* GraphQL */ `
  "What a phone or tablet paired with a venue does. Its powers come from the server's table alone."
  enum VenueDeviceRole {
    "Every feature: devices, tables, cameras, bills, payments, reports."
    MANAGER
    "The counter: tables, staff calls, bills, payments and closing the shift."
    REGISTER
    "The kitchen: orders and their status."
    KITCHEN
    "A smart camera phone: reports counts and table occupancy only."
    CAMERA
    "An AI processor that runs the on-device model for camera feeds: reports counts and occupancy only."
    PROCESSOR
  }

  "One thing a device may do."
  enum VenueDevicePower {
    MANAGE_DEVICES
    MANAGE_TABLES
    VIEW_TABLES
    SET_TABLE_STATUS
    STAFF_TASKS
    MANAGE_CAMERAS
    CAMERA_REPORT
    VIEW_INSIGHTS
    BILLING
    TAKE_PAYMENTS
    CLOSE_SHIFT
    VIEW_ORDERS
    UPDATE_ORDER_STATUS
  }

  "Where the device list files a device."
  enum VenueDeviceGroup {
    "Management and orders: manager, register and kitchen screens."
    MANAGEMENT
    "Local AI devices: camera phones and AI processors."
    LOCAL_AI
  }

  enum VenueDevicePlatform {
    ANDROID
    IOS
    WEB
    OTHER
  }

  "A device paired with a venue. Its session is never sent back after pairing."
  type VenueDevice {
    id: ID!
    venue_id: ID!
    name: String!
    role: VenueDeviceRole!
    group: VenueDeviceGroup!
    platform: VenueDevicePlatform!
    model: String!
    "Seen within the online window."
    online: Boolean!
    last_seen_at: String
    "Who handed out the code: Owner, Duncit staff or the manager device's name."
    paired_by: String!
    permissions: [VenueDevicePower!]!
    "Set once the device has been signed out for good."
    revoked_at: String
    created_at: String!
  }

  "A venue's paired devices, as the devices screen groups them."
  type VenueDeviceList {
    "Management and orders devices."
    management: [VenueDevice!]!
    "Local AI devices."
    local_ai: [VenueDevice!]!
    online: Int!
    total: Int!
    "A device seen within this many minutes counts as online."
    online_window_minutes: Int!
  }

  "A fresh pairing code. Show it, or its QR, on this screen only; it works for five minutes."
  type VenuePairingCode {
    "Six digits."
    code: String!
    "What the QR encodes: duncitvenue://pair?code=XXXXXX"
    qr_payload: String!
    "The same QR as a PNG data URL, ready to show: the new phone scans it instead of typing the code."
    qr_data_url: String!
    expires_at: String!
    role: VenueDeviceRole!
    device_name: String!
  }

  "What a pairing code would join, for the new phone to review before it accepts."
  type VenuePairingPreview {
    venue_id: ID!
    venue_name: String!
    area: String!
    "Address, area and city in one line."
    location: String!
    role: VenueDeviceRole!
    device_name: String!
    paired_by: String!
    permissions: [VenueDevicePower!]!
    expires_at: String!
  }

  "A device that has just joined. Keep the session on the device; every device call takes it as deviceSession."
  type VenuePairingResult {
    device_session: String!
    expires_at: String!
    device: VenueDevice!
  }

  "A device's heartbeat answer."
  type VenueDeviceHeartbeat {
    device: VenueDevice!
    "The server's clock."
    server_time: String!
    "A fresh session to keep instead of the old one, in the session's last month; null otherwise."
    device_session: String
    expires_at: String
  }

  "Details the new phone sends about itself when it accepts a code."
  input VenuePairingDeviceInput {
    platform: VenueDevicePlatform!
    "Up to 80 characters, e.g. Pixel 8."
    model: String
  }

  input CreateVenuePairingCodeInput {
    venue_id: ID!
    role: VenueDeviceRole!
    "1 to 60 characters, e.g. Counter tablet."
    device_name: String!
    "For a camera phone: the camera it will be, added by itself the moment the phone joins. A door camera starts with a counting line across the middle of its picture."
    camera: VenuePairingCameraInput
  }

  "The camera a phone becomes when it joins."
  input VenuePairingCameraInput {
    "1 to 60 characters, e.g. Front door."
    name: String!
    "Which door; cameras on the same door are counted once. Empty uses the camera's name."
    area: String
    purpose: VenueCameraPurpose!
  }

  extend type Query {
    "Venue owner or a manager device: the venue's paired devices, grouped, with who is online."
    venueDevices(venue_id: ID!, deviceSession: String): VenueDeviceList!
    "Public, rate-limited: what a pairing code would join, so the new phone can review it before accepting."
    previewVenuePairing(code: String!): VenuePairingPreview!
  }

  extend type Mutation {
    "Venue owner or a manager device: a six-digit code (and its QR) that pairs one more device for one role. Replaces this maker's earlier unused code."
    createVenuePairingCode(input: CreateVenuePairingCodeInput!, deviceSession: String): VenuePairingCode!
    "Public, rate-limited: join the venue with a pairing code. Single use; answers the device session."
    acceptVenuePairing(code: String!, device: VenuePairingDeviceInput!): VenuePairingResult!
    "Public, rate-limited: refuse a pairing code. It stops working."
    declineVenuePairing(code: String!): Boolean!
    "Venue owner or a manager device: rename a paired device."
    renameVenueDevice(device_id: ID!, name: String!, deviceSession: String): VenueDevice!
    "Venue owner or a manager device: change what a paired device may do. Takes effect on its next call."
    setVenueDeviceRole(device_id: ID!, role: VenueDeviceRole!, deviceSession: String): VenueDevice!
    "Venue owner or a manager device: sign a device out for good. It must be paired again."
    revokeVenueDevice(device_id: ID!, deviceSession: String): VenueDevice!
    "A paired device: say it is alive. Answers a fresh session in the session's last month."
    heartbeatVenueDevice(deviceSession: String!): VenueDeviceHeartbeat!
  }
`;
