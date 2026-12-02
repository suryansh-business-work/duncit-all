/**
 * The nearby filter's contract lives in @duncit/forms/schemas: mWeb's dialog
 * and the native sheet refuse the same distances and counts, the server's own
 * range (NEARBY_PODS_LIMITS). Re-exported so the form folder keeps its shape.
 */
export { makeNearbyFilterSchema, nearbyFilterDefaults, type NearbyFilterValues } from '@duncit/forms/schemas';
