import { useNavigate } from 'react-router';
import { Alert, Stack } from '@mui/material';
import type { GoogleSignupHandoff } from '@duncit/utils';
import SocialRoundButtons from '../../components/SocialRoundButtons';
import type { useGoogleSignup } from '../../hooks/useGoogleSignup';
import { useWithRedirect } from '../../utils/redirect';
import GoogleSignupInviteDialog from '../login-page/GoogleSignupInviteDialog';

interface Props {
  google: ReturnType<typeof useGoogleSignup>;
}

/**
 * The signup page's Google and Apple buttons, and the question a returned
 * credential can raise: "you're already on Duncit — log in?".
 *
 * "Log me in" carries the credential, unspent, to the login screen — the one
 * place that knows every way a provider login can answer (a session, the
 * link-consent step for an email/password account, two-factor). Nothing is
 * signed in from here.
 */
export default function SocialSignupDoor({ google }: Readonly<Props>) {
  const navigate = useNavigate();
  const authLink = useWithRedirect();

  const logInInstead = () => {
    const held = google.existing;
    if (!held) return;
    google.dismissExisting();
    const socialLogin: GoogleSignupHandoff = {
      idToken: held.credential.idToken,
      email: held.email,
      provider: held.credential.provider,
    };
    navigate(authLink('/login'), { state: { socialLogin } });
  };

  return (
    <Stack spacing={2}>
      <SocialRoundButtons
        intent="SIGN_UP"
        loading={google.checking}
        onCredential={(credential) => {
          google.start(credential).catch(() => undefined);
        }}
        onError={google.setError}
      />
      <GoogleSignupInviteDialog
        open={!!google.existing}
        prompt="EXISTS"
        provider={google.existing?.credential.provider ?? 'GOOGLE'}
        email={google.existing?.email ?? ''}
        onAccept={logInInstead}
        onDismiss={google.dismissExisting}
      />
      {google.error && (
        <Alert data-testid="google-signup-error" severity="error" sx={{ width: '100%' }}>
          {google.error}
        </Alert>
      )}
    </Stack>
  );
}
