import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { fireAndForget, type LevelFns } from '@duncit/logs';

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

/** Hands the host's logger and navigation to every part of one tool. */
export function SmartHost({ logger, onNavigate, children }: Readonly<VenueSmartHostProps & { children: ReactNode }>) {
  const value = useMemo(() => ({ logger, onNavigate }), [logger, onNavigate]);
  return <HostContext.Provider value={value}>{children}</HostContext.Provider>;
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
