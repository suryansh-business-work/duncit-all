import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import PhoneLook from './PhoneLook';

/** A Venue Smart place a tool can send the owner to; the host app maps each to its own route. */
export type VenueSmartPlace =
  | { to: 'tables' }
  | { to: 'table'; id: string }
  | { to: 'devices' }
  | { to: 'cameras' }
  | { to: 'camera'; id: string }
  /** The counter with this venue's bill on the desk. */
  | { to: 'bill'; id: string; venueId: string };

/** What every Venue Smart floor tool is given by the app that mounts it (Partners console, mWeb). */
export interface VenueSmartHostProps {
  /** The host's own logger: failures are logged by where they happened, never with what was typed. */
  logger: LevelFns;
  /** Opens another Venue Smart place: the host owns the routes and the venue picker. */
  onNavigate: (place: VenueSmartPlace) => void;
}

const HostContext = createContext<VenueSmartHostProps | null>(null);

interface SmartHostProps extends Pick<VenueSmartHostProps, 'logger'>, Partial<Pick<VenueSmartHostProps, 'onNavigate'>> {
  children: ReactNode;
}

/**
 * Hands the host's logger and navigation to every part of one tool. A tool
 * whose parts lead nowhere (the staff live view switch) gives no navigation:
 * a part that then tries to go somewhere is logged.
 */
export function SmartHost({ logger, onNavigate, children }: Readonly<SmartHostProps>) {
  const value = useMemo(
    () => ({ logger, onNavigate: onNavigate ?? ((place: VenueSmartPlace) => logger.warn('venue-smart', 'navigate', { to: place.to })) }),
    [logger, onNavigate],
  );
  return (
    <HostContext.Provider value={value}>
      <PhoneLook>{children}</PhoneLook>
    </HostContext.Provider>
  );
}

/** The mounting app's logger and navigation; a part rendered outside its tool is a programming error. */
export function useSmartHost(): VenueSmartHostProps {
  const host = useContext(HostContext);
  if (!host) throw new Error('useSmartHost: a Venue Smart part was rendered outside its tool (SmartHost is missing).');
  return host;
}

/** A Try again that logs its own failure through the host's logger instead of dropping it. */
export function useReread(): (refetch: () => Promise<unknown>, where: string) => () => void {
  const { logger } = useSmartHost();
  return useCallback((refetch, where) => () => fireAndForget(refetch(), logger, 'venue-smart', where), [logger]);
}
