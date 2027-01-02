import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { PinnedActions } from '@/components/PinnedActions';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VenuePricingInput } from '@/generated/graphql/graphql';
import {
  formRuleInput,
  makeVenuePricingSchema,
  savedToInput,
  toPricingValues,
  type RegularHours,
  type SavedPricing,
  type VenuePricingValues,
} from '@/forms/venue-pricing';
import { PriceRulesSection } from '@/forms/venue-pricing/PriceRulesSection';
import { DateOverridesSection } from '@/forms/venue-price-rules/DateOverridesSection';
import {
  makeDateOverridesSchema,
  overrideInput,
  toDateOverridesValues,
  type DateOverridesValues,
} from '@/forms/venue-price-rules/date-overrides.types';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

/**
 * The saved pricing with ONLY its price rules replaced — the server stores
 * pricing whole, so the model, rates, fees, hours and blocked dates go back
 * exactly as saved (the Partner app's `pricingWithPart('rules', …)`).
 */
export function priceRulesInput(
  saved: SavedPricing,
  rules: VenuePricingValues,
  overrides: DateOverridesValues,
): VenuePricingInput {
  return savedToInput(saved, {
    price_rules: [...rules.rules.map(formRuleInput), ...overrides.overrides.map(overrideInput)],
  });
}

interface Props {
  saved: SavedPricing;
  regular: RegularHours;
  /** Replaces the pricing; rejects when the server refuses. */
  onSave: (input: VenuePricingInput) => Promise<void>;
}

/** Price Rules' one form: weekday surcharges and date ranges, then date overrides, saved together. */
export function PriceRulesForm({ saved, regular, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const rulesSchema = useMemo(() => makeVenuePricingSchema(t), [t]);
  const overridesSchema = useMemo(() => makeDateOverridesSchema(t), [t]);
  const rulesForm = useForm<VenuePricingValues, unknown, VenuePricingValues>({
    resolver: formResolver<VenuePricingValues>(rulesSchema),
    defaultValues: toPricingValues(saved, regular),
  });
  const overridesForm = useForm<DateOverridesValues, unknown, DateOverridesValues>({
    resolver: formResolver<DateOverridesValues>(overridesSchema),
    defaultValues: toDateOverridesValues(saved),
  });
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { reset: resetRules } = rulesForm;
  const { reset: resetOverrides } = overridesForm;

  // A saved (and re-read) pricing is what both lists show next.
  useEffect(() => {
    resetRules(toPricingValues(saved, regular));
    resetOverrides(toDateOverridesValues(saved));
  }, [saved, regular, resetRules, resetOverrides]);

  const dirty = rulesForm.formState.isDirty || overridesForm.formState.isDirty;

  const submit = async () => {
    setDone(false);
    setError(null);
    // Only the rules are checked: the rest of the pricing goes back as saved.
    const rulesOk = await rulesForm.trigger(['rules']);
    const overridesOk = await overridesForm.trigger();
    if (!rulesOk || !overridesOk) return;
    setSaving(true);
    try {
      await onSave(priceRulesInput(saved, rulesForm.getValues(), overridesForm.getValues()));
      setDone(true);
    } catch (e) {
      setError(toErrorMessage(e, t('venuePricing.part.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <YStack gap={spacing.cardGap} testID="venue-price-rules-card">
      <SurfaceCard testID="venue-price-rules-list">
        <PriceRulesSection control={rulesForm.control} />
      </SurfaceCard>
      <SurfaceCard testID="venue-price-overrides-card">
        <DateOverridesSection control={overridesForm.control} />
      </SurfaceCard>
      <PinnedActions>
        {error ? (
          <Text testID="venue-price-rules-error" role="alert" fontSize={13} color="$danger">
            {error}
          </Text>
        ) : null}
        {done ? (
          <Text testID="venue-price-rules-saved" role="status" fontSize={13} color="$success">
            {t('venuePricing.part.saved')}
          </Text>
        ) : null}
        <PrimaryButton
          testID="venue-price-rules-save"
          label={t('venuePricing.part.save')}
          onPress={() => fireAndForget(submit())}
          disabled={!dirty || saving}
          loading={saving}
        />
      </PinnedActions>
    </YStack>
  );
}
