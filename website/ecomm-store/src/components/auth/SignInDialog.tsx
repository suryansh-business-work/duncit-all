import { useId, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { Box, Dialog, DialogContent, DialogTitle, Divider, Link, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';

import { signupUrl } from '../../config/env';
import { GOOGLE_SIGN_IN_CONFIG } from '../../graphql/settings';
import { useStoreSession } from '../../app/providers/SessionProvider';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { GoogleSignInButton } from './GoogleSignInButton';
import { OtpSignInForm } from './otp-sign-in';
import { PasswordSignInForm } from './password-sign-in';
import { SignInWelcome } from './SignInWelcome';

const PAPER_SX = { borderRadius: `${T.radius.card}px`, bgcolor: T.page, backgroundImage: 'none', overflow: 'hidden', m: { xs: '16px', md: '32px' }, width: { xs: 'calc(100% - 32px)' } } as const;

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
    <Dialog open={dialogOpen} onClose={closeSignIn} aria-labelledby={titleId} fullWidth maxWidth="md" slotProps={{ paper: { sx: PAPER_SX } }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 6fr)' }, overflow: 'auto' }}>
        <SignInWelcome />
        <Box sx={{ p: { xs: '4px', md: '24px' } }}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', pr: 1 }}>
            <DialogTitle id={titleId} sx={{ typography: 'h2', fontSize: '1.875rem' }}>
              {t('ecommStore.auth.title')}
            </DialogTitle>
            <DuncitIconButton aria-label={t('ecommStore.auth.close')} onClick={closeSignIn}>
              <CloseIcon />
            </DuncitIconButton>
          </Stack>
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
