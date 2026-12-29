import { useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import { Alert, Stack } from '@mui/material';
import type { SocialProvider } from '@duncit/utils';
import AuthSubmit from '../../components/auth-ui/AuthSubmit';
import ConsentRow from '../../components/auth-ui/ConsentRow';
import JoinedCard from '../../components/auth-ui/JoinedCard';
import JoinedField from '../../components/auth-ui/JoinedField';
import ReferralField, { ReferralLink } from '../../components/auth-ui/ReferralField';
import { useSignupPolicies } from '../../components/policy-acceptance/useSignupPolicies';
import { useTranslation } from '../../i18n/useTranslation';
import { useMinSignupAge } from '../../utils/dateFormat';
import {
  makeSocialSignupSchema,
  socialSignupDefaults,
  type SocialSignupValues,
} from './social-signup.types';

interface Props {
  provider: SocialProvider;
  /** The name the provider shared with this credential, '' when it shared none. */
  providerName: string;
  referralCode: string;
  busy: boolean;
  errorMessage: string | null;
  onSubmit: (values: SocialSignupValues, policyIds: string[]) => void;
}

/**
 * The last step of a Google or Apple signup: the consent tick and Create
 * account. Google names the account from its own token, so no name is asked;
 * Apple's name travels from here, and the box shows only when the one Apple
 * shared is missing or cannot be used.
 */
export default function SocialSignupForm({
  provider,
  providerName,
  referralCode,
  busy,
  errorMessage,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const minAge = useMinSignupAge();
  const signup = useSignupPolicies();
  const schema = useMemo(() => {
    const full = makeSocialSignupSchema(t, minAge);
    return provider === 'GOOGLE' ? full.partial({ name: true }) : full;
  }, [t, minAge, provider]);
  // Decided once, as the step opens: a box that vanished while being typed into
  // would take the focus with it.
  const [askName] = useState(
    () =>
      provider === 'APPLE' &&
      !makeSocialSignupSchema(t, minAge).shape.name.safeParse(providerName).success,
  );
  const [referralOpen, setReferralOpen] = useState(Boolean(referralCode));
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SocialSignupValues, unknown, SocialSignupValues>({
    defaultValues: {
      ...socialSignupDefaults,
      name: provider === 'APPLE' ? providerName : undefined,
      referralCode,
    },
    resolver: zodResolver(schema) as unknown as Resolver<SocialSignupValues, unknown, SocialSignupValues>,
    mode: 'onTouched',
  });
  const blocked = signup.loading || signup.failed;
  const failure = errorMessage ?? (signup.failed ? t('policyAcceptance.loadFailed') : null);

  const submit = handleSubmit((values) => {
    if (blocked) return;
    onSubmit(values, signup.policies.map((policy) => policy.id));
  });

  return (
    <form data-testid="social-signup-form" noValidate onSubmit={submit}>
      <Stack spacing={2}>
        {askName && (
          <JoinedCard messages={[{ id: 'name-message', text: errors.name?.message, tone: 'error' }]}>
            <JoinedField
              control={control}
              name="name"
              label={t('mweb.signup.nameLabel')}
              icon={<PersonOutlineRoundedIcon />}
              autoComplete="name"
              describedBy="name-message"
            />
          </JoinedCard>
        )}
        {referralOpen && (
          <ReferralField control={control} name="referralCode" error={errors.referralCode?.message} />
        )}
        <ConsentRow control={control} name="consent" minAge={minAge} signup={signup} />
        {failure && (
          <Alert severity="error" data-testid="signup-error">
            {failure}
          </Alert>
        )}
        <AuthSubmit data-testid="signup-submit" loading={busy} disabled={blocked}>
          {busy ? t('mweb.quickAuth.checking') : t('mweb.quickAuth.createAccount')}
        </AuthSubmit>
        {!referralOpen && <ReferralLink onOpen={() => setReferralOpen(true)} />}
      </Stack>
    </form>
  );
}
