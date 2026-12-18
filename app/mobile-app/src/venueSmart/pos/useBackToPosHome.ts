import { usePosNav } from './posNav';

/**
 * "Back to the counter" once a bill is done, voided or a shift closed: the POS
 * counter screen (VenueSmartPos), the one already open below or a new one.
 * Venue Studio answers this specifier with its POS tab (src/overrides).
 */
export function useBackToPosHome(): () => void {
  const navigation = usePosNav();
  return () => navigation.popTo('VenueSmartPos');
}
