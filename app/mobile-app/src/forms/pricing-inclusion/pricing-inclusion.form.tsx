import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text } from 'tamagui';
import { pricingInclusionSchema } from '@duncit/forms/schemas';
import { logs } from '@duncit/logs';
import {
  PRICING_INCLUSION_COPY,
  PRICING_INCLUSION_INTRO_KEY,
  parseApiError,
  pricingInclusionFormValues,
  pricingInclusionInput,
  type PricingInclusionFormValues,
} from '@duncit/utils';

import { PrimaryButton } from '@/components/PrimaryButton';
import { PricingInclusionFields } from '@/components/pricing-inclusion/PricingInclusionFields';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import type { PricingInclusionFormProps } from './pricing-inclusion.types';

/**
 * One level's venue-offer pricing switches on their own — a venue's (its
 * owner's Fees & Minimum Spend screen) or a host's (Host Options › Venue Offer
 * Pricing): title, what the level is for, the two switches, the note that a
 * change only prices new offers, and Save (enabled once something changed).
 * Validated by @duncit/forms `pricingInclusionSchema`; saving sends
 * @duncit/utils `pricingInclusionInput`. A save is announced as a status line —
 * the app's toast — and a failure as an alert under the switches. The Tamagui
 * twin of @duncit/availability-calendar `PricingInclusionForm` (rule 29).
 */
export function PricingInclusionForm({
  level,
  own,
  inherited,
  onSave,
  disabled = false,
  testID,
}: Readonly<PricingInclusionFormProps>) {
  const { t } = useTranslation();
  // Keyed on the values, not the objects: a caller re-reading its venue must not wipe an edit in progress.
  const gstOwn = own?.venue_gst_inclusive;
  const feeOwn = own?.venue_commission_inclusive;
  const { gst_inclusive: gstDefault, commission_inclusive: feeDefault } = inherited;
  const defaults = useMemo(
    () =>
      pricingInclusionFormValues(
        { venue_gst_inclusive: gstOwn, venue_commission_inclusive: feeOwn },
        { gst_inclusive: gstDefault, commission_inclusive: feeDefault },
        level,
      ),
    [gstOwn, feeOwn, gstDefault, feeDefault, level],
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm<PricingInclusionFormValues, unknown, PricingInclusionFormValues>({
    resolver: formResolver<PricingInclusionFormValues>(pricingInclusionSchema),
    defaultValues: defaults,
  });
  const { reset, formState } = form;
  const busy = formState.isSubmitting;

  useEffect(() => reset(defaults), [defaults, reset]);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    setSaved(false);
    try {
      await onSave(pricingInclusionInput(values, level));
      // What was saved is now the form's baseline, so Save waits for the next change.
      reset(values);
      setSaved(true);
    } catch (saveError) {
      const fallback = t(PRICING_INCLUSION_COPY.saveFailed);
      setError(parseApiError(saveError, fallback) || fallback);
      logs.mobileApp.warn('PricingInclusionForm', 'save', { error: saveError, level });
    }
  });

  return (
    <SurfaceCard gap={12} testID={testID}>
      <SectionHeader title={t(PRICING_INCLUSION_COPY.title)} />
      <Text fontSize={13} color="$muted">
        {t(PRICING_INCLUSION_INTRO_KEY[level])}
      </Text>
      <PricingInclusionFields
        control={form.control}
        level={level}
        inherited={inherited}
        testID={testID}
        disabled={disabled || busy}
      />
      <Text fontSize={12} color="$muted">
        {t(PRICING_INCLUSION_COPY.appliesNote)}
      </Text>
      {error ? (
        <Text testID={`${testID}-error`} role="alert" fontSize={13} color="$danger">
          {error}
        </Text>
      ) : null}
      {saved && !formState.isDirty ? (
        <Text testID={`${testID}-saved`} role="status" fontSize={13} color="$success">
          {t(PRICING_INCLUSION_COPY.saved)}
        </Text>
      ) : null}
      {disabled ? null : (
        <PrimaryButton
          testID={`${testID}-save`}
          label={t(PRICING_INCLUSION_COPY.save)}
          onPress={() => {
            submit().catch(() => undefined);
          }}
          disabled={!formState.isDirty || busy}
          loading={busy}
        />
      )}
    </SurfaceCard>
  );
}
