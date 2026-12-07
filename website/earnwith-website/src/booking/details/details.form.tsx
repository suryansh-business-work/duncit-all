import { useEffect, useRef, type ReactNode } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { EMPTY_DETAILS, SIGNUP_POLICIES, type SignupPolicy, detailsSchema, type DetailsValues } from '@duncit/earn-meeting';
import { ERROR, FIELD, LABEL, PRIMARY_BUTTON } from '../ui';
import { useGqlQuery, useContactCheck, type ContactCheckReporter } from '@duncit/earn-meeting/react';
import { logs } from '@duncit/logs';
import { AccountSection } from './AccountSection';
import type { DetailsFormProps } from './details.types';

const NO_POLICIES: SignupPolicy[] = [];

/** A failed live check is logged for us, never shown: bookEarnMeeting checks the same thing before it books. */
const reportContactCheck: ContactCheckReporter = (error, field, kind) => logs.website.earnwith.warn('booking', 'useContactCheck', { error, field, kind });

/** One labelled input with its error tied to it for assistive tech. */
function Field({ id, label, error, children }: Readonly<{ id: string; label: string; error?: string | null; children: ReactNode }>) {
  return (
    <div>
      <label className={LABEL} htmlFor={id}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className={ERROR}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Who the call is with and how to reach them — plus the switch to create their Duncit account at the same time. */
export function DetailsForm({ graphqlUrl, kind, copy, initial, notice, onSubmit }: Readonly<DetailsFormProps>) {
  // The policies arrive only once the switch is turned on; the resolver reads
  // the latest list through a ref so the form keeps one stable resolver.
  const policiesRef = useRef<readonly SignupPolicy[]>(NO_POLICIES);
  const resolver: Resolver<DetailsValues> = (values, context, options) =>
    zodResolver(detailsSchema(copy, policiesRef.current))(values, context, options);
  const { register, control, handleSubmit, watch, formState } = useForm<DetailsValues>({
    defaultValues: initial ?? EMPTY_DETAILS,
    resolver,
    mode: 'onTouched',
  });
  const createAccount = watch('create_account');
  const policyQuery = useGqlQuery<{ signupPolicies: SignupPolicy[] }>(graphqlUrl, SIGNUP_POLICIES, {}, createAccount, copy.loadFailed);
  const policies = policyQuery.data?.signupPolicies ?? NO_POLICIES;
  useEffect(() => {
    policiesRef.current = policies;
  }, [policies]);

  const contact = useContactCheck(graphqlUrl, kind, control, copy, reportContactCheck);
  const { errors } = formState;
  // The form's own rule speaks first; the live check only once the value is well formed.
  const messages: Partial<Record<keyof DetailsValues, string | null | undefined>> = {
    name: errors.name?.message,
    email: errors.email?.message ?? contact.emailError,
    phone_extension: errors.phone_extension?.message,
    phone_number: errors.phone_number?.message ?? contact.phoneError,
    notes: errors.notes?.message,
  };
  const blocked = !!contact.emailError || !!contact.phoneError || contact.checking;
  const invalid = (name: keyof DetailsValues) => ({
    'aria-invalid': !!messages[name],
    'aria-describedby': messages[name] ? `details-${name}-error` : undefined,
  });

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={handleSubmit((values) => {
        if (!blocked) onSubmit(values);
      })}
    >
      <Field id="details-name" label={copy.nameLabel} error={messages.name}>
        <input id="details-name" className={FIELD} autoComplete="name" {...invalid('name')} {...register('name')} />
      </Field>
      <Field id="details-email" label={copy.emailLabel} error={messages.email}>
        <input id="details-email" type="email" className={FIELD} autoComplete="email" inputMode="email" {...invalid('email')} {...register('email')} />
      </Field>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <Field id="details-phone_extension" label={copy.dialLabel} error={messages.phone_extension}>
          <input id="details-phone_extension" className={FIELD} autoComplete="tel-country-code" inputMode="tel" {...invalid('phone_extension')} {...register('phone_extension')} />
        </Field>
        <Field id="details-phone_number" label={copy.phoneLabel} error={messages.phone_number}>
          <input id="details-phone_number" className={FIELD} autoComplete="tel-national" inputMode="numeric" {...invalid('phone_number')} {...register('phone_number')} />
        </Field>
      </div>
      <Field id="details-notes" label={copy.notesLabel} error={messages.notes}>
        <textarea id="details-notes" rows={3} className={FIELD} {...invalid('notes')} {...register('notes')} />
      </Field>
      <AccountSection
        control={control}
        errors={errors}
        on={createAccount}
        policies={{ list: policies, loading: policyQuery.loading, error: policyQuery.error, reload: policyQuery.reload }}
        copy={copy}
      />
      <div>
        <p className="sr-only" aria-live="polite">
          {contact.checking ? copy.contactChecking : ''}
        </p>
        {notice ? (
          <p role="alert" className={`${ERROR} mb-3`}>
            {notice}
          </p>
        ) : null}
        <button type="submit" className={PRIMARY_BUTTON} disabled={blocked || (createAccount && policyQuery.loading)}>
          {copy.detailsSubmit}
          <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
