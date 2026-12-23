/**
 * A review link opened signed out: "Give Duncit feedback" needs an account, so
 * the venue is parked here, the guest signs in, and RootNavigator opens the
 * feedback form the moment the signed-in stack exists — the same replay a
 * booking link gets (pendingBooking.ts), the native twin of mWeb's `?redirect`.
 */
let pendingVenueId: string | null = null;

export function rememberPendingVenueFeedback(venueId: string): void {
  pendingVenueId = venueId;
}

/** Reads and clears the parked venue — the form must open once. */
export function consumePendingVenueFeedback(): string | null {
  const id = pendingVenueId;
  pendingVenueId = null;
  return id;
}
