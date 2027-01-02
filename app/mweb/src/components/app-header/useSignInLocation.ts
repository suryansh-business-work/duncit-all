import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';
import { isLocationAskPending, locationAsked } from '../../user-info/sign-in-location';
import { matchLocation, matchZone, type MatchableLocation } from './gps-match';
import { locateAddress } from './useGeoLocation';

interface Options {
  /** The account and the city list have both answered. */
  ready: boolean;
  /** The account has no saved city: a full screen asks before the browser does. */
  askFirst: boolean;
  locations: MatchableLocation[];
  onFound: (locationId: string, zoneName: string) => void;
  /** Refused, not found, or somewhere Duncit is not. */
  onMissing: () => void;
  /** They would rather choose the city themselves. */
  onManual: () => void;
}

/**
 * Right after a login or a signup: ask the browser for the device's place and
 * hand over the city it is in — at once for somebody with a saved city, after
 * their yes on the full-screen ask for somebody without. `asking` holds back the
 * default city meanwhile; `pickedByHand` lets a pick made before the answer win
 * over it. Native twin: services/sign-in-location.
 */
export function useSignInLocation({
  ready,
  askFirst,
  locations,
  onFound,
  onMissing,
  onManual,
}: Readonly<Options>) {
  const [asking, setAsking] = useState(isLocationAskPending);
  const [locating, setLocating] = useState(false);
  const picked = useRef(false);

  const locate = useCallback(() => {
    // The mark is dropped as the question is asked, so it is asked once.
    locationAsked();
    locateAddress()
      .then((address) => ({ address, match: matchLocation(locations, address) }))
      .catch((error: unknown) => {
        logs.mWeb.warn('useSignInLocation', 'locate', { error });
        return null;
      })
      .then((found) => {
        setLocating(false);
        setAsking(false);
        if (picked.current) return;
        if (found?.match) onFound(found.match.id, matchZone(found.match, found.address.pincode));
        else onMissing();
      });
  }, [locations, onFound, onMissing]);

  useEffect(() => {
    if (ready && !askFirst && isLocationAskPending()) locate();
  }, [ready, askFirst, locate]);

  const pickedByHand = useCallback(() => {
    picked.current = true;
  }, []);

  const prompt = {
    open: locating || (ready && askFirst && isLocationAskPending()),
    locating,
    onAllow: () => {
      setLocating(true);
      locate();
    },
    onManual: () => {
      locationAsked();
      // A late answer from the browser must not move them off their own choice.
      picked.current = true;
      setLocating(false);
      setAsking(false);
      onManual();
    },
  };

  return { asking, pickedByHand, prompt };
}
