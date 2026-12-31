import { useState, type JSX } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useWithRedirect } from '../../utils/redirect';
import IntroSlider from './IntroSlider';
import { hasSeenIntro, markIntroSeen } from './introSeen';

/**
 * Shows the slider once, in front of the login screen. A visitor who was sent to
 * sign in from a particular page goes straight to it: the slider must not stand
 * between a shared link and what it points at. The login screen's "Getting
 * started" (IntroLink) opens it again as its own history entry, for anyone.
 */
export default function IntroGate({ children }: Readonly<{ children: JSX.Element }>) {
  const navigate = useNavigate();
  const authLink = useWithRedirect();
  const [params] = useSearchParams();
  const [seen, setSeen] = useState(hasSeenIntro);
  const redirect = params.get('redirect');
  const reopened = (useLocation().state as { intro?: boolean } | null)?.intro === true;

  if (!reopened && (seen || (redirect && redirect !== '/'))) return children;

  const leave = () => {
    markIntroSeen();
    setSeen(true);
  };
  return (
    <IntroSlider
      onStart={() => {
        leave();
        navigate(authLink('/register'));
      }}
      onLogin={() => {
        leave();
        // Back to the login entry the slider was opened from.
        if (reopened) navigate(-1);
      }}
    />
  );
}
