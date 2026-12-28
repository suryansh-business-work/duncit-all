import { useId, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { Box, Dialog, DialogContent, DialogTitle, Divider, Link, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

import { signupUrl } from '../../config/env';
import { GOOGLE_SIGN_IN_CONFIG } from '../../graphql/settings';
import { useStoreSession } from '../../app/providers/SessionProvider';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { withMotion } from '../../theme/motion';
import { CircleButton } from '../CircleButton';
import { GoogleSignInButton } from './GoogleSignInButton';
import { OtpSignInForm } from './otp-sign-in';
import { PasswordSignInForm } from './password-sign-in';
import { SignInWelcome } from './SignInWelcome';

const RADIUS = `${T.radius.card}px`;
/** A card in the middle from a tablet up; on a phone a sheet that rises from the bottom, in reach of the thumb. */
const PAPER_SX = {
  borderRadius: { xs: `${RADIUS} ${RADIUS} 0 0`, md: RADIUS },
  bgcolor: T.page,
  backgroundImage: 'none',
  overflow: 'hidden',
  m: { xs: 0, md: '32px' },
  width: '100%',
  maxWidth: { xs: '100%', md: 900 },
  maxHeight: { xs: '94dvh', md: 'calc(100% - 64px)' },
  ...withMotion({ '@keyframes signInSheet': { from: { transform: 'translateY(48px)' }, to: { transform: 'none' } }, animation: 'signInSheet 260ms cubic-bezier(.2,.8,.2,1)' }),
} as const;
const DIALOG_SX = { '& .MuiDialog-container': { alignItems: { xs: 'flex-end', md: 'center' } } } as const;
const CLOSE_SX = { position: 'absolute', top: '12px', right: '12px', zIndex: 1 } as const;

const METHOD_SX = {
  bgcolor: T.brandTint,
  borderRadius: T.radius.pill,
  p: '4px',
  '& .MuiToggleButton-root': { border: 0, borderRadius: `${T.radius.pill}px !important`, minHeight: 44, color: T.ink, fontSize: '1rem', fontWeight: 500, textTransform: 'none' },
  '& .Mui-selected, & .Mui-selected:hover': { bgcolor: `${T.navBar} !important`, color: `${T.onBrand} !important` },
} as const;

type Method = 'PASSWORD' | 'CODE';

/**
 * Sign in to the store: password, a one-time code, or Google. New shoppers are
 * sent to the Duncit signup in a new tab, because accounts are only made there.
 */
export function SignInDialog() {
  const { t } = useStoreT();
  const { dialogOpen, closeSignIn, completeSignIn } = useStoreSession();
  const [method, setMethod] = useState<Method>('PASSWORD');
  const titleId = useId();
  // Asked only once the dialog opens, so a page view (and its server render)
  // never waits on it. Blank hides "Continue with Google" entirely.
  const { data } = useQuery(GOOGLE_SIGN_IN_CONFIG, { fetchPolicy: 'cache-first', skip: !dialogOpen });
  const googleClientId = data?.publicClientConfig.google_client_id.trim() ?? '';
  return (
    <Dialog open={dialogOpen} onClose={closeSignIn} aria-labelledby={titleId} fullWidth maxWidth="md" sx={DIALOG_SX} slotProps={{ paper: { sx: PAPER_SX } }}>
      <CircleButton aria-label={t('ecommStore.auth.close')} onClick={closeSignIn} sx={CLOSE_SX}>
        <CloseIcon />
      </CircleButton>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 6fr)' }, overflow: 'auto' }}>
        <SignInWelcome />
        <Box sx={{ p: { xs: '4px', md: '24px' } }}>
          <DialogTitle id={titleId} sx={{ typography: 'h2', fontSize: { xs: '1.5rem', md: '1.875rem' }, pb: { xs: '12px', md: '16px' } }}>
            {t('ecommStore.auth.title')}
          </DialogTitle>
          <DialogContent>
            <Stack spacing={2.5}>
              <ToggleButtonGroup
                exclusive
                fullWidth
                value={method}
                aria-label={t('ecommStore.auth.method')}
                sx={METHOD_SX}
                onChange={(_event, next: Method | null) => {
                  if (next) setMethod(next);
                }}
              >
                <ToggleButton value="PASSWORD">{t('ecommStore.auth.withPassword')}</ToggleButton>
                <ToggleButton value="CODE">{t('ecommStore.auth.withCode')}</ToggleButton>
              </ToggleButtonGroup>
              {method === 'PASSWORD' ? (
                <PasswordSignInForm onToken={completeSignIn} />
              ) : (
                <OtpSignInForm onToken={completeSignIn} />
              )}
              {googleClientId ? (
                <GoogleOAuthProvider clientId={googleClientId}>
                  <Divider>{t('ecommStore.auth.or')}</Divider>
                  <GoogleSignInButton onToken={completeSignIn} />
                </GoogleOAuthProvider>
              ) : null}
              <Typography variant="body2" sx={{ textAlign: 'center' }}>
                {t('ecommStore.auth.newHere')}{' '}
                <Link href={signupUrl()} target="_blank" rel="noopener noreferrer">
                  {t('ecommStore.auth.createAccount')}
                </Link>
              </Typography>
            </Stack>
          </DialogContent>
        </Box>
      </Box>
    </Dialog>
  );
}
