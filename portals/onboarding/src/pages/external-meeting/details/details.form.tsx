import { useEffect, useRef } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { detailsSchema, EMPTY_DETAILS, SIGNUP_POLICIES, type DetailsValues, type SignupPolicy } from '@duncit/earn-meeting';
import { useContactCheck, useGqlQuery, type ContactCheckReporter } from '@duncit/earn-meeting/react';
import { BusyLine } from '../LoadState';
import { AccountSection } from './AccountSection';
import { ContactField } from './ContactField';
import type { DetailsFormProps } from './details.types';

const NO_POLICIES: SignupPolicy[] = [];

/** A failed live check is logged for us, never shown: bookEarnMeeting checks the same thing before it books. */
export const reportContactCheck: ContactCheckReporter = (error, field, kind) =>
  logs.portal.onboarding.warn('external-meeting', 'useContactCheck', { error, field, kind });

/** Who the call is with and how to reach them — plus the switch to create their Duncit account at the same time. */
export function DetailsForm({ graphqlUrl, kind, copy, initial, notice, onSubmit }: Readonly<DetailsFormProps>) {
  // The policies arrive only once the switch is turned on; the resolver reads
  // the latest list through a ref so the form keeps one stable resolver.
  const policiesRef = useRef<readonly SignupPolicy[]>(NO_POLICIES);
  const resolver: Resolver<DetailsValues> = (values, context, options) => zodResolver(detailsSchema(copy, policiesRef.current))(values, context, options);
  const { control, handleSubmit, watch, formState } = useForm<DetailsValues>({ defaultValues: initial ?? EMPTY_DETAILS, resolver, mode: 'onTouched' });
  const createAccount = watch('create_account');
  const policyQuery = useGqlQuery<{ signupPolicies: SignupPolicy[] }>(graphqlUrl, SIGNUP_POLICIES, {}, createAccount, copy.loadFailed);
  const policies = policyQuery.data?.signupPolicies ?? NO_POLICIES;
  useEffect(() => {
    policiesRef.current = policies;
  }, [policies]);

  const contact = useContactCheck(graphqlUrl, kind, control, copy, reportContactCheck);
  const blocked = !!contact.emailError || !!contact.phoneError || contact.checking;

  return (
    <Stack
      component="form"
      spacing={1}
      noValidate
      onSubmit={handleSubmit((values) => {
        if (!blocked) onSubmit(values);
      })}
    >
      <ContactField control={control} name="name" label={copy.nameLabel} autoComplete="name" />
      <ContactField control={control} name="email" label={copy.emailLabel} type="email" autoComplete="email" inputMode="email" liveError={contact.emailError} />
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 2fr', sm: '1fr 3fr' } }}>
        <ContactField control={control} name="phone_extension" label={copy.dialLabel} autoComplete="tel-country-code" inputMode="tel" />
        <ContactField control={control} name="phone_number" label={copy.phoneLabel} autoComplete="tel-national" inputMode="numeric" liveError={contact.phoneError} />
      </Box>
      <ContactField control={control} name="notes" label={copy.notesLabel} multiline minRows={3} />
      <AccountSection
        control={control}
        errors={formState.errors}
        on={createAccount}
        policies={{ list: policies, loading: policyQuery.loading, error: policyQuery.error, reload: policyQuery.reload }}
        copy={copy}
      />
      <Stack spacing={1.5} sx={{ pt: 2 }}>
        {contact.checking ? <BusyLine label={copy.contactChecking} /> : null}
        {notice ? <Alert severity="error">{notice}</Alert> : null}
        <Box>
          <DuncitButton type="submit" variant="contained" endIcon={<ArrowForwardIcon />} disabled={blocked || (createAccount && policyQuery.loading)}>
            {copy.detailsSubmit}
          </DuncitButton>
        </Box>
      </Stack>
    </Stack>
  );
}
