/**
 * The Host Studio's three pod pages — Your Pods, Requested Pods and Draft Pods —
 * and the tabs on each, as the server buckets them (`myHostPodsTable` with
 * `statuses` and `lifecycle`). The Partner app, mWeb and native all read these,
 * so a tab asks the server the same question, and shows the same count,
 * everywhere.
 */
import type { PodRowStatus } from './pod-row-status';

/** The server's lifecycle buckets (`PodLifecycle` in the API). */
export type HostPodLifecycle = 'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'CANCELLED';

export type HostPodPage = 'pods' | 'requested' | 'drafts';

export interface HostPodTab {
  key: string;
  labelKey: string;
  /** Any of these row statuses. */
  statuses: readonly PodRowStatus[];
  /** And this lifecycle bucket, when set. */
  lifecycle: HostPodLifecycle | null;
  /** The one line an empty tab says. */
  emptyKey: string;
}

/** A page's tabs — never empty, so the first is always there to fall back to. */
type HostPodTabs = readonly [HostPodTab, ...HostPodTab[]];

export const HOST_POD_TABS: Readonly<Record<HostPodPage, HostPodTabs>> = {
  // Your Pods: published pods by where they sit in time. A finished pod is Past
  // whether or not finance has settled it yet.
  pods: [
    { key: 'upcoming', labelKey: 'studioMenu.pods.upcoming', statuses: ['ACTIVE'], lifecycle: 'UPCOMING', emptyKey: 'studioMenu.pods.emptyUpcoming' },
    { key: 'live', labelKey: 'studioMenu.pods.live', statuses: ['ACTIVE'], lifecycle: 'ONGOING', emptyKey: 'studioMenu.pods.emptyLive' },
    { key: 'past', labelKey: 'studioMenu.pods.past', statuses: ['ACTIVE', 'COMPLETED'], lifecycle: 'COMPLETED', emptyKey: 'studioMenu.pods.emptyPast' },
  ],
  // Requested Pods: waiting for the venue to say yes, or turned down.
  requested: [
    { key: 'waiting', labelKey: 'studioMenu.pods.waiting', statuses: ['AWAITING_VENUE'], lifecycle: null, emptyKey: 'studioMenu.pods.emptyWaiting' },
    { key: 'rejected', labelKey: 'studioMenu.pods.rejected', statuses: ['VENUE_REJECTED'], lifecycle: null, emptyKey: 'studioMenu.pods.emptyRejected' },
  ],
  // Draft Pods: pods saved without publishing (the Create a Pod autosaves are
  // listed beside them, from their own query).
  drafts: [
    { key: 'saved', labelKey: 'studioMenu.pods.saved', statuses: ['DRAFT'], lifecycle: null, emptyKey: 'studioMenu.pods.emptySaved' },
  ],
};

/** A page's tab by its key (the `tab` URL parameter); the first tab otherwise. */
export function hostPodTab(page: HostPodPage, key: string | null | undefined): HostPodTab {
  const tabs = HOST_POD_TABS[page];
  return tabs.find((tab) => tab.key === key) ?? tabs[0];
}

/** How many rows a page asks for at a time ("Show more" asks for the next). */
export const HOST_POD_PAGE_SIZE = 20;

/** The Your Pods filters a host can set on top of the tabs (time is the tab). */
export interface HostPodFilters {
  /** PHYSICAL or VIRTUAL; ALL leaves it open. */
  type: 'ALL' | 'PHYSICAL' | 'VIRTUAL';
  /** PAID or FREE; ALL leaves it open. */
  price: 'ALL' | 'PAID' | 'FREE';
}

export const DEFAULT_HOST_POD_FILTERS: HostPodFilters = { type: 'ALL', price: 'ALL' };

/** One filter of the server's table engine (`TableFilterInput`). */
export interface HostPodTableFilter {
  field: string;
  op: 'eq' | 'ne';
  value: string;
}

/**
 * The filters as the server's table query takes them, so a page of rows and its
 * total are already filtered (a client-side filter over one page would not be).
 * Physical means "not virtual": a pod saved before `pod_mode` existed is physical.
 */
export function hostPodTableFilters(filters: HostPodFilters): HostPodTableFilter[] {
  const out: HostPodTableFilter[] = [];
  if (filters.type === 'VIRTUAL') out.push({ field: 'pod_mode', op: 'eq', value: 'VIRTUAL' });
  if (filters.type === 'PHYSICAL') out.push({ field: 'pod_mode', op: 'ne', value: 'VIRTUAL' });
  if (filters.price !== 'ALL') out.push({ field: 'pod_type', op: 'eq', value: filters.price });
  return out;
}

/** How many filters are set away from their default — the filter button's count. */
export function activeHostPodFilterCount(filters: HostPodFilters): number {
  return (filters.type === 'ALL' ? 0 : 1) + (filters.price === 'ALL' ? 0 : 1);
}
