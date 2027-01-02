import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import {
  APPLY_LOCATION_EVENT,
  OPEN_LOCATION_PICKER_EVENT,
  SET_MY_SELECTED_LOCATION,
  type ApplyLocationDetail,
} from './queries';
import { useSignInLocation } from './useSignInLocation';
import type { LocationLike } from '../../utils/location-tree';

interface Options {
  me?: { selected_location_id?: string | null; city?: string | null } | null;
  meSettled: boolean;
  locations: LocationLike[];
  selectedLocationId: string;
  selectedZoneName: string;
  onLocationChange: (id: string) => void;
  onZoneChange: (zone: string) => void;
}

/**
 * The header's location half: the city the device is in right after a sign-in
 * (asked for on a full screen when none is saved), the default city once `me`
 * has answered, the picker's draft, persisting a real pick, and the two window events other
 * screens use to open the picker or apply a city outright. Moved out of
 * AppHeader (over the line cap) unchanged — call it before the header's own
 * super-category default so both defaults still land in one commit.
 */
export function useHeaderLocation({
  me,
  meSettled,
  locations,
  selectedLocationId,
  selectedZoneName,
  onLocationChange,
  onZoneChange,
}: Readonly<Options>) {
  const [persistSelectedLocation] = useMutation<any>(SET_MY_SELECTED_LOCATION, {
    onError: () => undefined,
  });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draftLocationId, setDraftLocationId] = useState('');
  const [draftZone, setDraftZone] = useState('');

  // Persist an explicit location choice — the city AND its area — so it sticks
  // across sessions/devices. The auto-default below does NOT persist — only a
  // real user pick does. A new area in the same city is a change too.
  const persistLocation = useCallback(
    (id: string, zone: string) => {
      if (!id || (id === me?.selected_location_id && zone === selectedZoneName)) return;
      persistSelectedLocation({ variables: { locationId: id, zoneName: zone || null } }).catch(() => undefined);
    },
    [persistSelectedLocation, me?.selected_location_id, selectedZoneName]
  );

  // The person's own city: the one they saved, or the one on their profile.
  const ownLocationId = useMemo(() => {
    const persisted = locations.find((l) => l.id === me?.selected_location_id);
    const city = me?.city?.toLowerCase();
    const cityMatch = city ? locations.find((l) => l.location_name?.toLowerCase() === city) : undefined;
    return persisted?.id ?? cityMatch?.id ?? '';
  }, [locations, me?.selected_location_id, me?.city]);

  const commitLocation = useCallback(
    (id: string, zone: string) => {
      onLocationChange(id);
      onZoneChange(zone);
      persistLocation(id, zone);
    },
    [onLocationChange, onZoneChange, persistLocation]
  );

  const openBlankPicker = useCallback(() => {
    setDraftLocationId('');
    setDraftZone('');
    setDialogOpen(true);
  }, []);

  // No place from the device and no city of their own: they pick one, starting blank.
  const askForCity = useCallback(() => {
    if (!ownLocationId) openBlankPicker();
  }, [ownLocationId, openBlankPicker]);

  const { asking, pickedByHand, prompt } = useSignInLocation({
    ready: meSettled && locations.length > 0,
    // Only an account that answered and holds no city: an unread one is not asked.
    askFirst: !!me && !me.selected_location_id,
    locations,
    onFound: commitLocation,
    onMissing: askForCity,
    onManual: openBlankPicker,
  });

  // Both defaults wait for `me`, so they land in ONE commit: each re-keys the
  // page (App.tsx), and landing apart would remount Home twice.
  useEffect(() => {
    if (!meSettled || selectedLocationId || locations.length === 0) return;
    // Their own city; else the first — but not while the device is still being asked.
    if (ownLocationId || !asking) onLocationChange(ownLocationId || locations[0].id);
  }, [meSettled, locations, selectedLocationId, ownLocationId, asking, onLocationChange]);

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocationId),
    [locations, selectedLocationId]
  );

  const openLocationPicker = useCallback(() => {
    setDraftLocationId(selectedLocationId);
    setDraftZone(selectedZoneName);
    setDialogOpen(true);
  }, [selectedLocationId, selectedZoneName]);

  // Open the picker when another screen (e.g. the Clubs page note) asks for it.
  useEffect(() => {
    globalThis.addEventListener(OPEN_LOCATION_PICKER_EVENT, openLocationPicker);
    return () => globalThis.removeEventListener(OPEN_LOCATION_PICKER_EVENT, openLocationPicker);
  }, [openLocationPicker]);

  // Apply a city + area another screen chose outright — the "Switch to …"
  // button on a pod, club or venue reached from a link into another city. It
  // lands exactly where a pick in the dialog would: state, then persisted.
  useEffect(() => {
    const applyLocation = (event: Event) => {
      const { locationId, zoneName } = (event as CustomEvent<ApplyLocationDetail>).detail;
      pickedByHand();
      commitLocation(locationId, zoneName);
    };
    globalThis.addEventListener(APPLY_LOCATION_EVENT, applyLocation);
    return () => globalThis.removeEventListener(APPLY_LOCATION_EVENT, applyLocation);
  }, [commitLocation, pickedByHand]);

  /** The props the header's LocationDialog takes besides the location lists. */
  const dialog = {
    open: dialogOpen,
    onClose: () => setDialogOpen(false),
    draftLocationId,
    setDraftLocationId,
    draftZone,
    setDraftZone,
    // Apply: commit the draft, persist it, close.
    onApply: () => {
      pickedByHand();
      commitLocation(draftLocationId, draftZone);
      setDialogOpen(false);
    },
    // A GPS match with live pods: commit it outright and close.
    onAutoApply: (locationId: string, zoneName: string) => {
      setDraftLocationId(locationId);
      setDraftZone(zoneName);
      pickedByHand();
      commitLocation(locationId, zoneName);
      setDialogOpen(false);
    },
  };

  return { selectedLocation, openLocationPicker, dialog, ask: prompt };
}
