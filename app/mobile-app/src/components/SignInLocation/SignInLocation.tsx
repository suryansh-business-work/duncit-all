import { useEffect, useState } from 'react';

import { LocationDialog } from '@/components/LocationDialog';
import { setLocationAfterSignIn } from '@/services/sign-in-location';
import { useAuthStore } from '@/stores/auth.store';
import { fireAndForget } from '@/utils/fire-and-forget';

/**
 * Mounted once at the app root: every login and signup asks for the device's
 * location at once, and opens the city picker when that leaves no city. The
 * picker waits for the referral and survey steps, which come before the app.
 */
export function SignInLocation() {
  const token = useAuthStore((s) => s.token);
  const locationPending = useAuthStore((s) => s.locationPending);
  const locationAsked = useAuthStore((s) => s.locationAsked);
  const inApp = useAuthStore((s) => s.surveyCompleted && !s.referralPromptPending);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!token) setPicking(false);
    if (!token || !locationPending) return;
    locationAsked();
    fireAndForget(setLocationAfterSignIn(token).then(setPicking));
  }, [token, locationPending, locationAsked]);

  if (!picking || !inApp) return null;
  return <LocationDialog open onClose={() => setPicking(false)} />;
}
