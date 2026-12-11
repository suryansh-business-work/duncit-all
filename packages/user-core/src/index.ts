export { ME_FIELDS, buildMeQuerySource } from './me-selection';
export {
  accountEmail,
  accountName,
  can,
  canAny,
  hasAppAccess,
  initials,
  normalizeMe,
} from './derive';
export {
  DUID_STORAGE_KEY,
  deviceTimezone,
  getOrCreateDuid,
  makeDevice,
  makeDeviceId,
} from './device';
export {
  isPortalTokenPending,
  isPortalTokenVerified,
  readSessionClaim,
  type PortalSessionClaim,
} from './session-claim';
export {
  NO_REDIS_HEADER,
  NO_REDIS_STORAGE_KEY,
  resolveNoRedisFlag,
} from './no-redis';
export {
  APP_HEADER,
  APP_ID_HEADER,
  APP_VERSION_HEADER,
  PLATFORM_HEADER,
  SURFACE_HEADER,
  clientIdentityHeaders,
  nativeBuildHeaders,
  nativeBuildIdentity,
  nativePlatformHeaders,
} from './surface';
export type { ClientSurface, ClientSurfaceName, ExpoBuildConfig, NativeBuildIdentity, NativePlatformName } from './surface';
export {
  ACCOUNT_DELETION_REVOKE_REASON,
  SESSION_REVOKED_EVENT,
  USER_CHANGED_EVENT,
  holdSessionRevoked,
  parseUserChangedFrame,
  releaseSessionRevoked,
  subscribeSessionRevoked,
  subscribeUserChanged,
} from './realtime';
export type { SessionRevokedFrame, SocketLike, UserChangedFrame } from './realtime';
export type {
  FeatureFlags,
  SessionDevice,
  SessionSnapshot,
  SessionStatus,
  SessionUser,
} from './types';
export { PRODUCT_EVENTS, SESSION_TIMEOUT_MS, deviceTypeForWidth } from './analytics/taxonomy';
export type { ClickstreamMicro, ClickstreamMicroFields, ProductEventName, ProductEventPayload, ProductPlatform, ProductProperties } from './analytics/taxonomy';
export { createSessionClock } from './analytics/session';
export type { SessionClock } from './analytics/session';
export { createEventQueue } from './analytics/queue';
export type { EventQueue, QueueStorage } from './analytics/queue';
export { redactText } from './analytics/redact';
export { isIdSegment, screenNameFromPath } from './analytics/screen';
export { createProductTracker } from './analytics/tracker';
export type { ElementRef, EventContext, ProductTracker, TrackerOptions } from './analytics/tracker';
export { CLICKSTREAM_EVENTS, CLICKSTREAM_SCHEMA_VERSION, LEGACY_EVENTS } from './analytics/clickstream/events';
export type { ClickstreamEventName } from './analytics/clickstream/events';
export { createClickstreamGate, createConfigRefresher, screenMatches } from './analytics/clickstream/config';
export type { ClickstreamClientConfig, ClickstreamComponentRule, ClickstreamGate, ClickstreamScreenRule, ConfigRefresherOptions, GateContext } from './analytics/clickstream/config';
export { fnv1a, inSample } from './analytics/clickstream/sampling';
export { createFrustrationDetector } from './analytics/clickstream/frustration';
export type { FrustrationDetector, FrustrationSignal } from './analytics/clickstream/frustration';
export { classifyTouch, createDoubleTapDetector } from './analytics/clickstream/gestures';
export type { Gesture, GestureDirection, GestureKind, TouchPoint } from './analytics/clickstream/gestures';
export { createVisibilityTracker } from './analytics/clickstream/visibility';
export type { VisibilityEvent } from './analytics/clickstream/visibility';
export { createScrollTracker, depthOf } from './analytics/clickstream/scroll';
export type { ScrollEvent } from './analytics/clickstream/scroll';
export { createReplayBuffer } from './analytics/clickstream/replayBuffer';
export type { ReplayChunk, ReplayBufferOptions } from './analytics/clickstream/replayBuffer';
