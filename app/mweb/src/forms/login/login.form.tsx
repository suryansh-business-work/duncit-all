import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Stack } from '@mui/material';
import AuthSubmit from '../../components/auth-ui/AuthSubmit';
import JoinedCard from '../../components/auth-ui/JoinedCard';
import JoinedField from '../../components/auth-ui/JoinedField';
import { useTranslation } from '../../i18n/useTranslation';
import {
  loginPasswordDefaults,
  makeLoginPasswordSchema,
  type LoginPasswordValues,
} from './login.types';

interface Props {
  /** The address or number being signed in, for the password manager. */
  username: string;
  loading: boolean;
  /** What the server said about the last try. */
  errorMessage: string | null;
  onSubmit: (values: LoginPasswordValues) => void;
}

/** Step two of sign-in: the password, and nothing else. */
export default function LoginForm({ username, loading, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginPasswordValues, unknown, LoginPasswordValues>({
    defaultValues: loginPasswordDefaults,
    resolver: zodResolver(makeLoginPasswordSchema(t)) as unknown as Resolver<
      LoginPasswordValues,
      unknown,
      LoginPasswordValues
    >,
  });

  return (
    <form data-testid="login-form" noValidate onSubmit={handleSubmit(onSubmit)}>
      {/* A password manager saves the pair; the address was typed a step ago. */}
      <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
      <Stack spacing={2}>
        <JoinedCard
          messages={[
            { id: 'password-error', text: errors.password?.message ?? errorMessage, tone: 'error' },
          ]}
        >
          <JoinedField
            control={control}
            name="password"
            type="password"
            label={t('mweb.auth.passwordLabel')}
            icon={<LockOutlinedIcon />}
            autoComplete="current-password"
            // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the password step the person just asked for (WCAG 2.4.3)
            autoFocus
            errorText={errorMessage}
            describedBy="password-error"
          />
        </JoinedCard>
        <AuthSubmit data-testid="login-submit" loading={loading}>
          {loading ? t('mweb.quickAuth.checking') : t('mweb.quickAuth.logIn')}
        </AuthSubmit>
      </Stack>
    </form>
  );
}
