import { useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import type { SocialCredential } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { parseApiError } from '../utils/parseApiError';
import { SOCIAL_SIGNUP_STATUS } from '../pages/register-page/queries';

/** A credential for somebody already on Duncit, waiting on "log in instead?". */
export interface ExistingSocialAccount {
  credential: SocialCredential;
  email: string;
}

/**
 * The door a returned Google (or Apple) credential goes through first.
 *
 * `signupWithGoogle` is new-account-only, so before anything else the server is
 * asked whether the person is already on Duncit. Someone who is gets "log in
 * instead?"; someone who is not goes to the consent step through `onNew`, with
 * the credential still unspent.
 */
export function useGoogleSignup(onNew: (credential: SocialCredential, email: string) => void) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [existing, setExisting] = useState<ExistingSocialAccount | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One check at a time: a ref holds within the tick, before the busy flag renders.
  const inFlight = useRef(false);

  const start = async (next: SocialCredential) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setChecking(true);
    try {
      const { data } = await client.query({
        query: SOCIAL_SIGNUP_STATUS,
        variables: { input: { provider: next.provider, id_token: next.idToken } },
        // An answer about whether an account exists must never come from cache.
        fetchPolicy: 'no-cache',
      });
      const status = data?.socialSignupStatus;
      if (!status) setError(t('mweb.auth.somethingWentWrong'));
      else if (status.exists) setExisting({ credential: next, email: status.email });
      else onNew(next, status.email);
    } catch (e) {
      // Nothing is opened on a failed ask: the provider button can be pressed again.
      logs.mWeb.error('useGoogleSignup', 'socialSignupStatus', { error: e, provider: next.provider });
      setError(parseApiError(e));
    } finally {
      setChecking(false);
      inFlight.current = false;
    }
  };

  return {
    existing,
    dismissExisting: () => setExisting(null),
    checking,
    error,
    setError,
    start,
  };
}
