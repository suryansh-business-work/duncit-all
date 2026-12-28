import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { brandCompletionPercent, brandStepStates } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { makeBrandSchema, toFormValues, type BrandFormValues } from '../schema';
import type { EcommBrand } from '../queries';
import { toBrandWizardFacts } from '@duncit/forms/schemas';

/**
 * The wizard's form plus the live judgement of every step: the form values as
 * the partner types them, and the integration/consent facts the server holds.
 * The form resets when a different brand loads, never on a save — a save
 * returns what was just typed.
 */
export function useBrandWizard(brand: EcommBrand | null, accountEmail: string) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeBrandSchema(t), [t]);
  const form = useForm<BrandFormValues, any, BrandFormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<BrandFormValues, any, BrandFormValues>,
    defaultValues: toFormValues(brand, accountEmail),
    mode: 'onBlur',
  });
  const { reset, watch } = form;
  const brandId = brand?.id;

  useEffect(() => {
    if (brandId) reset(toFormValues(brand, accountEmail));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandId]);

  // The account arrives after the form is built: a new brand's contact email still starts as the account's address.
  const { getValues, setValue } = form;
  useEffect(() => {
    if (!brandId && accountEmail && !getValues('contact_email')) setValue('contact_email', accountEmail);
  }, [brandId, accountEmail, getValues, setValue]);

  const values = watch();
  const facts = toBrandWizardFacts(values, {
    shipping_mode: brand?.shipping_mode,
    integrations: brand?.integrations,
    consent: brand?.consent,
  });
  const states = brandStepStates(facts);
  const percent = brandCompletionPercent(facts);

  return { form, facts, states, percent };
}

export type BrandWizardForm = ReturnType<typeof useBrandWizard>['form'];
