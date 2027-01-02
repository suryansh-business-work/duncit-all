import { useCallback, useState } from 'react';
import SplashScreen from '../SplashScreen';

const SHOWN_KEY = 'duncit_splash_shown';

/** The boot splash, once per browser session. index.html reads the same key. */
export default function BootSplash() {
  const [open, setOpen] = useState(() => !sessionStorage.getItem(SHOWN_KEY));
  const close = useCallback(() => {
    sessionStorage.setItem(SHOWN_KEY, '1');
    setOpen(false);
  }, []);
  return open ? <SplashScreen onDone={close} /> : null;
}
