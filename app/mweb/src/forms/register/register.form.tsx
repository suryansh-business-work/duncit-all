import { useMemo, useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import { Alert, Stack } from '@mui/material';
import { readContactIdentifier } from '@duncit/forms/schemas';
import { buildSignupStepperLabels, signupContactBlocksContinue } from '@duncit/utils';
import AuthSubmit from '../../components/auth-ui/AuthSubmit';
import ConsentRow from '../../components/auth-ui/ConsentRow';
import IdentifierField from '../../components/auth-ui/IdentifierField';
import JoinedCard from '../../components/auth-ui/JoinedCard';
import JoinedField from '../../components/auth-ui/JoinedField';
import ReferralField, { ReferralLink } from '../../components/auth-ui/ReferralField';
import { useSignupPolicies } from '../../components/policy-acceptance/useSignupPolicies';
import { useTranslation } from '../../i18n/useTranslation';
import { useMinSignupAge } from '../../utils/dateFormat';
import { signupMessages } from './register.messages';
import { makeQuickSignupSchema, type QuickSignupValues } from './register.types';
import { useEmailAvailability, usePhoneAvailability } from './useSignupContactCheck';

interface Props {
  initialValues: QuickSignupValues;
  busy: boolean;
  errorMessage: string | null;
  /** The answers, with every policy the tick accepted. */
  onSubmit: (values: QuickSignupValues, policyIds: string[]) => void;
}

/**
 * Join Duncit on one screen: name, mobile number or email, a password for an
 * address only, and the one consent tick.
 */
export default function RegisterForm({ initialValues, busy, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const minAge = useMinSignupAge();
  const signup = useSignupPolicies();
  const schema = useMemo(() => makeQuickSignupSchema(t, minAge), [t, minAge]);
  const [referralOpen, setReferralOpen] = useState(Boolean(initialValues.referralCode));
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<QuickSignupValues, unknown, QuickSignupValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema) as unknown as Resolver<QuickSignupValues, unknown, QuickSignupValues>,
    mode: 'onTouched',
  });

  const identifier = useWatch({ control, name: 'identifier' });
  const dial = useWatch({ control, name: 'phoneExtension' });
  const contact = readContactIdentifier(identifier, dial);
  const isPhone = contact.kind === 'PHONE';
  // Asked only of an address: a number proves itself with the code.
  const isEmail = contact.kind === 'EMAIL';
  const emailStatus = useEmailAvailability(isPhone ? '' : contact.email);
  const phoneStatus = usePhoneAvailability(dial, contact.phoneNumber);
  const status = isPhone ? phoneStatus : emailStatus;
  // A taken contact, or one still being asked about, cannot be joined with; nor
  // can anybody before the policies the tick accepts have arrived.
  const blocked = signupContactBlocksContinue(status) || signup.loading || signup.failed;

  const submit = handleSubmit((values) => {
    if (blocked) return;
    onSubmit(values, signup.policies.map((policy) => policy.id));
  });

  let submitLabel = isPhone ? t('mweb.quickAuth.sendWhatsappCode') : t('mweb.quickAuth.createAccount');
  if (busy) submitLabel = t('mweb.quickAuth.checking');
  const failure = errorMessage ?? (signup.failed ? t('policyAcceptance.loadFailed') : null);

  return (
    <form data-testid="register-form" noValidate onSubmit={submit}>
      <Stack spacing={2}>
        <JoinedCard
          messages={signupMessages({
            t,
            labels: buildSignupStepperLabels(t),
            isPhone,
            isEmail,
            status,
            errors: {
              name: errors.name?.message,
              identifier: errors.identifier?.message,
              password: errors.password?.message,
            },
          })}
        >
          <JoinedField
            control={control}
            name="name"
            label={t('mweb.signup.nameLabel')}
            icon={<PersonOutlineRoundedIcon />}
            autoComplete="name"
            describedBy="name-message"
          />
          <IdentifierField
            emptyIcon="mail"
            control={control}
            name="identifier"
            dialName="phoneExtension"
            describedBy="identifier-message"
            end={status === 'AVAILABLE' ? <CheckRoundedIcon color="success" /> : undefined}
          />
          {isEmail && (
            <JoinedField
              control={control}
              name="password"
              type="password"
              label={t('mweb.auth.passwordLabel')}
              icon={<LockOutlinedIcon />}
              autoComplete="new-password"
              describedBy="password-message"
            />
          )}
        </JoinedCard>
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
          {submitLabel}
        </AuthSubmit>
        {!referralOpen && <ReferralLink onOpen={() => setReferralOpen(true)} />}
      </Stack>
    </form>
  );
}
