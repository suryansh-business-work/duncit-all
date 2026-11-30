import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { pricingInclusionSchema } from '@duncit/forms/schemas';
import { createLogger } from '@duncit/logs';
import {
  PRICING_INCLUSION_COPY,
  PRICING_INCLUSION_INTRO_KEY,
  parseApiError,
  pricingInclusionFormValues,
  pricingInclusionInput,
  type PricingInclusionFormValues,
} from '@duncit/utils';
import PricingInclusionFields from './PricingInclusionFields';
import type { PricingInclusionFormProps } from './pricing-inclusion.types';

const logger = createLogger('portal');

/**
 * One level's venue-offer pricing switches on their own — a venue's (its
 * owner's Fees & Minimum Spend page) or a host's (their Venue Offer Pricing
 * page): title, what the level is for, the two switches, the note that a change
 * only prices new offers, and Save. Validated by @duncit/forms
 * `pricingInclusionSchema`; saving sends `pricingInclusionInput`.
 */
export default function PricingInclusionForm({
  level,
  own,
  inherited,
  onSave,
  saving = false,
  disabled = false,
  idPrefix,
}: Readonly<PricingInclusionFormProps>) {
  const { t } = useTranslation();
  const defaults = useMemo(() => pricingInclusionFormValues(own, inherited, level), [own, inherited, level]);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<PricingInclusionFormValues>({ resolver: zodResolver(pricingInclusionSchema), defaultValues: defaults });
  const { reset } = form;

  useEffect(() => reset(defaults), [defaults, reset]);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await onSave(pricingInclusionInput(values, level));
      notifySuccess(t(PRICING_INCLUSION_COPY.saved));
    } catch (saveError) {
      const fallback = t(PRICING_INCLUSION_COPY.saveFailed);
      setError(parseApiError(saveError, fallback) || fallback);
      logger.warn('PricingInclusionForm', 'save', { error: saveError, level });
    }
  });

  return (
    <form noValidate aria-label={t(PRICING_INCLUSION_COPY.title)} data-testid={idPrefix} onSubmit={submit}>
      <Stack spacing={1.5}>
        <Stack spacing={0.25}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
            {t(PRICING_INCLUSION_COPY.title)}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t(PRICING_INCLUSION_INTRO_KEY[level])}
          </Typography>
        </Stack>
        <PricingInclusionFields control={form.control} level={level} inherited={inherited} idPrefix={idPrefix} disabled={disabled} />
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t(PRICING_INCLUSION_COPY.appliesNote)}
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {!disabled && (
          <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
            <DuncitButton
              type="submit"
              variant="contained"
              startIcon={<SaveIcon />}
              loading={saving}
              disabled={!form.formState.isDirty}
              data-testid={`${idPrefix}-save`}
            >
              {t(PRICING_INCLUSION_COPY.save)}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    </form>
  );
}
