import { useEffect, useRef } from 'react';
import { create } from 'zustand';

interface LeadEvents {
  /** Bulk sends created since the app opened. */
  sends: number;
  /** Leads deleted from their own page since the app opened. */
  deletions: number;
}

/** What other screens did to the leads, for the list under them. */
export const useLeadEvents = create<LeadEvents>(() => ({ sends: 0, deletions: 0 }));

export const announceBulkSend = () => useLeadEvents.setState((now) => ({ sends: now.sends + 1 }));
export const announceLeadDeleted = () =>
  useLeadEvents.setState((now) => ({ deletions: now.deletions + 1 }));

interface Handlers {
  /** A bulk send took the selection: it is used up. */
  onSend: () => void;
  onDeleted: () => void;
}

/** Runs while the list is there, so it answers only what happened above it. */
export function useOnLeadEvents(handlers: Handlers) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(
    () =>
      useLeadEvents.subscribe((now, before) => {
        if (now.sends !== before.sends) latest.current.onSend();
        if (now.deletions !== before.deletions) latest.current.onDeleted();
      }),
    [],
  );
}
