import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NearbyLeadsValues } from '@duncit/forms/schemas';
import { fireAndForget, logs } from '@duncit/logs';

import {
  fromFilterValues,
  toFilterValues,
  type LeadListFilterValues,
} from '@/forms/lead-list-filters';
import type { LeadKind } from '@/features/leads/leadKinds';
import type { Translate } from '@/i18n/fallback';
import {
  EMPTY_LEAD_FILTERS,
  leadFilterChips,
  withoutFilter,
  type LeadFilterKey,
  type LeadFilterLabels,
  type LeadListFilters,
} from './filterFields';
import { LEAD_LIST_KINDS } from './listKinds';
import { FOLLOW_UP_FIRST, defaultSort, effectiveSort, type LeadListSort } from './listQuery';
import { useLeadList } from './useLeadList';
import { useNearbySearch } from './useNearbySearch';

const NO_LABELS: LeadFilterLabels = {};

/** "Within 5 km of you" / "Within 5 km of Bandra, Mumbai" — the portal's nearby chip. */
export function nearbyLabel(search: NearbyLeadsValues, t: Translate): string {
  const km = search.radius_km;
  if (search.source === 'me') return t('crm.nearby.chipMine', { vars: { km } });
  const place = search.area ? `${search.area}, ${search.city}` : search.city;
  return t('crm.nearby.chipPlace', { vars: { km, place } });
}

/**
 * Everything one kind's lead listing holds — search, filters, order and a
 * Nearby leads search — and the listing read they drive.
 */
export function useLeadListState(kind: LeadKind, t: Translate) {
  const definition = LEAD_LIST_KINDS[kind];
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<LeadListFilters>(EMPTY_LEAD_FILTERS);
  const [labels, setLabels] = useState(NO_LABELS);
  const [sort, setSort] = useState<LeadListSort>(FOLLOW_UP_FIRST);
  const nearby = useNearbySearch();
  const nearbyOn = Boolean(nearby.near);
  const list = useLeadList(
    { kind, search, filters, sort: effectiveSort(sort, nearbyOn), near: nearby.near },
    t('crmApp.common.loadFailed'),
  );
  const { start, clear } = nearby;
  const seq = list.summary.seq;

  // Turning a nearby search on or off starts the list fresh, as the portal's table remounts.
  const wasNearby = useRef(nearbyOn);
  useEffect(() => {
    if (wasNearby.current === nearbyOn) return;
    wasNearby.current = nearbyOn;
    setSearch('');
    setFilters(EMPTY_LEAD_FILTERS);
    setSort(defaultSort(nearbyOn));
  }, [nearbyOn]);

  const startNearby = useCallback(
    (values: NearbyLeadsValues) =>
      fireAndForget(start(values, seq), logs.crmApp, 'crm-app/LeadList', 'nearby'),
    [start, seq],
  );
  /** `names` are the labels of the picked people and super categories, for their chips. */
  const applyFilters = useCallback((values: LeadListFilterValues, names: LeadFilterLabels) => {
    const next = fromFilterValues(values);
    setFilters(next.filters);
    setSort(next.sort);
    setLabels(names);
  }, []);
  const removeFilter = useCallback(
    (key: LeadFilterKey) => setFilters((current) => withoutFilter(current, key)),
    [],
  );
  const removeAllFilters = useCallback(() => setFilters(EMPTY_LEAD_FILTERS), []);
  const clearFilters = useCallback(() => {
    setFilters(EMPTY_LEAD_FILTERS);
    setSort(defaultSort(nearbyOn));
  }, [nearbyOn]);

  const filterValues = useMemo(
    () => toFilterValues(filters, effectiveSort(sort, nearbyOn)),
    [filters, sort, nearbyOn],
  );
  const filterChips = useMemo(
    () => leadFilterChips(filters, { kind: definition, nearby: nearbyOn, labels }, t),
    [filters, definition, nearbyOn, labels, t],
  );

  return {
    definition,
    search,
    setSearch,
    list,
    nearbyOn,
    nearbySearch: nearby.search,
    nearbyLabel: nearby.near && nearby.search ? nearbyLabel(nearby.search, t) : null,
    scan: nearby.scanOf(list.summary, list.error, t),
    filterValues,
    filterChips,
    startNearby,
    clearNearby: clear,
    applyFilters,
    removeFilter,
    removeAllFilters,
    clearFilters,
  };
}
