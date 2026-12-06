import { useEffect, useRef, type ReactNode } from 'react';
import { useForm, type FieldError, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { SIGNUP_POLICIES, type SignupPolicy } from '../operations';
import { ERROR, FIELD, LABEL, PRIMARY_BUTTON } from '../ui';
import { useGqlQuery } from '../useGqlQuery';
import { AccountSection } from './AccountSection';
import { detailsSchema, type DetailsValues } from './details.schema';
import { EMPTY_DETAILS, type DetailsFormProps } from './details.types';

const NO_POLICIES: SignupPolicy[] = [];

/** One labelled input with its error tied to it for assistive tech. */
function Field({ id, label, error, children }: Readonly<{ id: string; label: string; error?: FieldError; children: ReactNode }>) {
  return (
    <div>
      <label className={LABEL} htmlFor={id}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className={ERROR}>
          {error.message}
        </p>
      ) : null}
    </div>
  );
}

/** Who the call is with and how to reach them — plus the switch to create their Duncit account at the same time. */
export function DetailsForm({ graphqlUrl, mainSiteUrl, copy, initial, onSubmit }: Readonly<DetailsFormProps>) {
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

  const { errors } = formState;
  const invalid = (name: keyof DetailsValues) => ({
    'aria-invalid': !!errors[name],
    'aria-describedby': errors[name] ? `details-${name}-error` : undefined,
  });

  return (
    <form className="grid gap-5" noValidate onSubmit={handleSubmit((values) => onSubmit(values))}>
      <Field id="details-name" label={copy.nameLabel} error={errors.name}>
        <input id="details-name" className={FIELD} autoComplete="name" {...invalid('name')} {...register('name')} />
      </Field>
      <Field id="details-email" label={copy.emailLabel} error={errors.email}>
        <input id="details-email" type="email" className={FIELD} autoComplete="email" inputMode="email" {...invalid('email')} {...register('email')} />
      </Field>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <Field id="details-phone_extension" label={copy.dialLabel} error={errors.phone_extension}>
          <input id="details-phone_extension" className={FIELD} autoComplete="tel-country-code" inputMode="tel" {...invalid('phone_extension')} {...register('phone_extension')} />
        </Field>
        <Field id="details-phone_number" label={copy.phoneLabel} error={errors.phone_number}>
          <input id="details-phone_number" className={FIELD} autoComplete="tel-national" inputMode="numeric" {...invalid('phone_number')} {...register('phone_number')} />
        </Field>
      </div>
      <Field id="details-notes" label={copy.notesLabel} error={errors.notes}>
        <textarea id="details-notes" rows={3} className={FIELD} {...invalid('notes')} {...register('notes')} />
      </Field>
      <AccountSection
        control={control}
        errors={errors}
        on={createAccount}
        policies={{ list: policies, loading: policyQuery.loading, error: policyQuery.error, reload: policyQuery.reload }}
        mainSiteUrl={mainSiteUrl}
        copy={copy}
      />
      <div>
        <button type="submit" className={PRIMARY_BUTTON} disabled={createAccount && policyQuery.loading}>
          {copy.detailsSubmit}
          <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
