import { createContext, useContext } from 'react';

/** Asks the venue-owner gate to look again — after a venue application, say. */
export const VenueAccessContext = createContext<() => void>(() => undefined);

export const useRecheckVenueAccess = () => useContext(VenueAccessContext);
