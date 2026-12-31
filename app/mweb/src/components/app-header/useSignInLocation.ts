import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';
import { isLocationAskPending, locationAsked } from '../../user-info/sign-in-location';
import { matchLocation, matchZone, type MatchableLocation } from './gps-match';
import { locateAddress } from './useGeoLocation';

interface Options {
  /** The account and the city list have both answered. */
  ready: boolean;
  locations: MatchableLocation[];
  onFound: (locationId: string, zoneName: string) => void;
  /** Refused, not found, or somewhere Duncit is not. */
  onMissing: () => void;
}

/**
 * Right after a login or a signup: ask the browser for the device's place and
 * hand over the city it is in. `asking` holds back the default city meanwhile;
 * `pickedByHand` lets a pick made before the answer win over it. Native twin:
 * services/sign-in-location.
 */
export function useSignInLocation({ ready, locations, onFound, onMissing }: Readonly<Options>) {
  const [asking, setAsking] = useState(isLocationAskPending);
  const picked = useRef(false);

  useEffect(() => {
    // The mark is dropped as the question is asked, so it is asked once.
    if (!ready || !isLocationAskPending()) return;
    locationAsked();
    locateAddress()
      .then((address) => ({ address, match: matchLocation(locations, address) }))
      .catch((error: unknown) => {
        logs.mWeb.warn('useSignInLocation', 'locate', { error });
        return null;
      })
      .then((found) => {
        setAsking(false);
        if (picked.current) return;
        if (found?.match) onFound(found.match.id, matchZone(found.match, found.address.pincode));
        else onMissing();
      });
  }, [ready, locations, onFound, onMissing]);

  const pickedByHand = useCallback(() => {
    picked.current = true;
  }, []);

  return { asking, pickedByHand };
}
