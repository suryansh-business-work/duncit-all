import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';

import { LocationDialog } from '@/components/LocationDialog';
import { hasNoSavedLocation, setLocationAfterSignIn } from '@/services/sign-in-location';
import { useAuthStore } from '@/stores/auth.store';
import { fireAndForget } from '@/utils/fire-and-forget';
import { LocationAsk } from './LocationAsk';

/** The full-screen ask: not showing, waiting for an answer, or asking the OS. */
type Ask = 'none' | 'ask' | 'locating';

/**
 * Mounted once at the app root: every login and signup asks for the device's
 * location, and opens the city picker when that leaves no city. An account with
 * no saved city is asked on a full screen first. Both wait for the referral and
 * survey steps, which come before the app.
 */
export function SignInLocation() {
  const token = useAuthStore((s) => s.token);
  const locationPending = useAuthStore((s) => s.locationPending);
  const locationAsked = useAuthStore((s) => s.locationAsked);
  const inApp = useAuthStore((s) => s.surveyCompleted && !s.referralPromptPending);
  const [ask, setAsk] = useState<Ask>('none');
  const [picking, setPicking] = useState(false);
  /** They left the question to choose by hand: a late answer must not move them. */
  const byHand = useRef(false);

  const locate = useCallback(
    (session: string) =>
      setLocationAfterSignIn(session, () => byHand.current)
        .catch((error: unknown) => {
          // Nothing could be set: they choose the city themselves.
          logs.mobileApp.warn('auth', 'sign-in-location', { error });
          return true;
        })
        .then((needsPick) => {
          setAsk('none');
          if (needsPick) setPicking(true);
        }),
    [],
  );

  useEffect(() => {
    if (!token) {
      setAsk('none');
      setPicking(false);
    }
    if (!token || !locationPending) return;
    byHand.current = false;
    locationAsked();
    fireAndForget(
      hasNoSavedLocation().then((none) => {
        if (useAuthStore.getState().token !== token) return undefined;
        if (!none) return locate(token);
        setAsk('ask');
        return undefined;
      }),
    );
  }, [token, locationPending, locationAsked, locate]);

  const close = () => {
    setAsk('none');
    setPicking(false);
  };

  if (!inApp) return null;
  const picker = picking ? <LocationDialog open onClose={close} /> : null;
  if (!token || ask === 'none') return picker;
  return (
    <LocationAsk
      locating={ask === 'locating'}
      onAllow={() => {
        setAsk('locating');
        fireAndForget(locate(token));
      }}
      onManual={() => {
        byHand.current = true;
        setPicking(true);
      }}
    >
      {picker}
    </LocationAsk>
  );
}
