/** @duncit/venue-smart/common — what the hosts of the floor tools (Tables, Devices, Cameras, Reports) share. */
export { SmartHost, useSmartHost, useReread, type VenueSmartHostProps, type VenueSmartPlace } from './host';
export { venueSmartBillOf, venueSmartPath } from './places';
export { useFloorCopy, type FloorT } from './copy';
export { useSmartFlags, type SmartFlags } from './flags';
export { default as SmartGate } from './SmartGate';
export { default as SwitchedOff } from './SwitchedOff';
export { default as LoadState } from './LoadState';
export { isFeatureOff, smartErrorCode, smartErrorMessage } from './errors';
export { useSmartAction, type SmartAction } from './useSmartAction';
export { dotStatusSx, groupedListSx, iconDiscSx, neutralButtonSx, onPhone, softButtonSx, softGround, useIsPhone } from './phone';
