import { Link as RouterLink } from 'react-router';
import { Alert, Link, Stack, Typography } from '@mui/material';
import type { SocialCredential } from '@duncit/utils';
import LegalLinks from '../../components/LegalLinks';
import SocialRoundButtons from '../../components/SocialRoundButtons';
import OrDivider from '../../components/auth-ui/OrDivider';
import { IdentifierForm, type IdentifierValues } from '../../forms/identifier';
import { useTranslation } from '../../i18n/useTranslation';
import { useWithRedirect } from '../../utils/redirect';

export interface SocialDoor {
  /** True while a Google or Apple credential is being spent. */
  loading: boolean;
  error: string | null;
  onCredential: (credential: SocialCredential) => void;
  onError: (message: string) => void;
}

interface Props {
  initialValues: IdentifierValues;
  onSubmit: (values: IdentifierValues) => void;
  social: SocialDoor;
}

/**
 * The login landing: one box, then Google and Apple, the way to signup and the
 * legal line.
 */
export default function LoginIdentifierStep({ initialValues, onSubmit, social }: Readonly<Props>) {
  const { t } = useTranslation();
  const authLink = useWithRedirect();

  return (
    <Stack spacing={2.5}>
      <IdentifierForm initialValues={initialValues} onSubmit={onSubmit} />
      <OrDivider />
      <SocialRoundButtons
        intent="SIGN_IN"
        loading={social.loading}
        onCredential={social.onCredential}
        onError={social.onError}
      />
      {social.error && (
        <Alert severity="error" sx={{ width: '100%' }}>
          {social.error}
        </Alert>
      )}
      <Stack spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('mweb.login.newHere')}{' '}
          <Link component={RouterLink} to={authLink('/register')} underline="always" data-testid="go-signup">
            {t('mweb.quickAuth.createAccount')}
          </Link>
        </Typography>
        <LegalLinks prefix={t('mweb.auth.legalContinue')} />
        <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'center' }}>
          {t('mweb.auth.appVersion', { vars: { version: __APP_VERSION__ } })}
        </Typography>
      </Stack>
    </Stack>
  );
}
