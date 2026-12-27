import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { useQuery } from '@apollo/client/react';

import { OFFER_POPUP } from '../../graphql/offer';
import { useBrowserState } from '../../lib/hydration';
import { paths } from '../../lib/paths';
import { readStored, STORAGE_KEYS, writeStored } from '../../lib/storage';
import { isAutomatedVisitor } from '../../lib/visitor';

const today = () => new Date().toDateString();
const CLAIMED = 'claimed';

/** Not seen today, never answered, and a person. */
function mayShow(): boolean {
  const seen = readStored(STORAGE_KEYS.offerSeen);
  return seen !== CLAIMED && seen !== today() && !isAutomatedVisitor();
}

/** Someone paying, or reading what they bought, is never interrupted. */
const QUIET = [paths.cart, paths.checkout, '/order', paths.account, paths.track];

/** How long to leave someone alone who has another dialog, menu or the cart open. */
const TRY_AGAIN_MS = 5000;
const somethingOpen = () => document.querySelector('.MuiModal-root') !== null;

/**
 * The one popup's timing: once a day at most, once the operator's delay has
 * passed since the store was opened, and never on the cart or the checkout or
 * over something else that is open.
 */
export function useOfferTiming() {
  const { pathname } = useLocation();
  const [allowed, setAllowed] = useBrowserState(mayShow, false);
  const { data } = useQuery(OFFER_POPUP, { skip: !allowed });
  const offer = data?.storeOfferPopup ?? null;
  const [open, setOpen] = useState(false);
  const delay = offer?.delay_seconds;
  const quiet = QUIET.some((path) => pathname.startsWith(path));

  useEffect(() => {
    if (delay === undefined || quiet || !allowed) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const show = () => {
      if (somethingOpen()) {
        timer = setTimeout(show, TRY_AGAIN_MS);
        return;
      }
      writeStored(STORAGE_KEYS.offerSeen, today());
      setOpen(true);
    };
    timer = setTimeout(show, Math.max(0, delay * 1000 - performance.now()));
    return () => clearTimeout(timer);
  }, [delay, quiet, allowed]);

  const close = useCallback(() => {
    setOpen(false);
    setAllowed(false);
  }, [setAllowed]);
  const remember = useCallback(() => writeStored(STORAGE_KEYS.offerSeen, CLAIMED), []);
  return { offer, open, close, remember };
}
