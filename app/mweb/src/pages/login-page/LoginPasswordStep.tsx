import { useState } from 'react';
import { Link, Stack } from '@mui/material';
import { firstGraphQLError, recoveryDestination, type RecoveryHandoff } from '@duncit/utils';
import AuthSubmit from '../../components/auth-ui/AuthSubmit';
import IdentityChip from '../../components/auth-ui/IdentityChip';
import { LoginForm, type LoginPasswordValues } from '../../forms/login';
import { useTranslation } from '../../i18n/useTranslation';
import { parseApiError } from '../../utils/parseApiError';

/** What the server answers a wrong password with. */
const WRONG_PASSWORD = 'Invalid email or password';

interface Props {
  contact: RecoveryHandoff;
  loading: boolean;
  onSubmit: (values: LoginPasswordValues) => Promise<void>;
  onUseCode: () => void;
  onForgotPassword: () => void;
  onChangeContact: () => void;
}

/**
 * The password step: who is signing in, the password, and the other ways in —
 * a code to the same address or number, or recovery.
 */
export default function LoginPasswordStep({
  contact,
  loading,
  onSubmit,
  onUseCode,
  onForgotPassword,
  onChangeContact,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [failure, setFailure] = useState<{ message: string; refused: boolean } | null>(null);
  const destination = recoveryDestination(contact.channel, contact.draft);
  const isEmail = contact.channel === 'EMAIL';

  const submit = async (values: LoginPasswordValues) => {
    setFailure(null);
    try {
      await onSubmit(values);
    } catch (e) {
      const message = parseApiError(e);
      setFailure({
        message: message === WRONG_PASSWORD ? t('mweb.quickAuth.wrongPassword') : message,
        refused: firstGraphQLError(e)?.extensions?.code === 'UNAUTHENTICATED',
      });
    }
  };

  const codeLink = isEmail ? t('mweb.quickAuth.emailCodeInstead') : t('mweb.quickAuth.sendWhatsappCode');
  const codeButton = isEmail ? t('mweb.quickAuth.emailMeCode') : t('mweb.quickAuth.sendWhatsappCode');

  return (
    <Stack spacing={2}>
      <IdentityChip value={destination} onChange={onChangeContact} />
      <LoginForm
        username={destination}
        loading={loading}
        errorMessage={failure?.message ?? null}
        onSubmit={(values) => {
          submit(values).catch(() => undefined);
        }}
      />
      {failure?.refused && (
        <AuthSubmit secondary type="button" data-testid="login-use-code" onClick={onUseCode}>
          {codeButton}
        </AuthSubmit>
      )}
      <Stack spacing={1} sx={{ alignItems: 'center' }}>
        {!failure?.refused && (
          <Link component="button" type="button" onClick={onUseCode} data-testid="login-use-code" variant="body2">
            {codeLink}
          </Link>
        )}
        <Link
          component="button"
          type="button"
          onClick={onForgotPassword}
          data-testid="go-forgot-password"
          variant="body2"
        >
          {t('mweb.login.forgotPassword')}
        </Link>
      </Stack>
    </Stack>
  );
}
