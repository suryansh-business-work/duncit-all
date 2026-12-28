import { useMemo, useState } from 'react';
import { useForm, type FieldErrors, type UseFormReturn } from 'react-hook-form';
import {
  PRODUCT_LISTING_STEP_FIELDS,
  buildProductModerationInput,
  listingStepLabels,
  makeProductListingSchema,
  productToValues,
  productViolationTarget,
  toSubmitInput,
  type ProductListingValues,
} from '@duncit/forms/schemas';

import type { BlockedViolation } from '@/components/create-pod/ModerationBlockedDialog';
import { PackageType, ProductListingDeliveryTarget } from '@/generated/graphql/graphql';
import {
  ModerateProductContentDocument,
  SubmitProductListingDocument,
  UpdateProductListingDocument,
} from '@/graphql/brand-products';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { enumMember } from '@/utils/enum-member';
import { toErrorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';
import { useAutoVariants } from './useAutoVariants';

export type ListingFormApi = UseFormReturn<ProductListingValues, unknown, ProductListingValues>;
type ListingErrors = FieldErrors<ProductListingValues>;

/** The first variant with something to fix; the open one when none has. */
const firstBadVariant = (errors: ListingErrors, open: number) => {
  const rows = Array.isArray(errors.variants) ? errors.variants : [];
  const bad = rows.findIndex(Boolean);
  return bad === -1 ? open : bad;
};

const VARIANT_PATH = 'variants.';

interface Options {
  brandId: string;
  /** The listing being edited; null for a new one. */
  product: BrandProduct | null;
  onSaved: () => void;
}

/**
 * The listing wizard: its form, the open step and variant, the AI check every
 * listing passes before it is sent, and the save. Values, rules and mapping are
 * the shared ones the Partner app's ListProductsForm runs on.
 */
export function useListingForm({ brandId, product, onSaved }: Options) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeProductListingSchema(t), [t]);
  const form: ListingFormApi = useForm<ProductListingValues, unknown, ProductListingValues>({
    resolver: formResolver<ProductListingValues>(schema),
    defaultValues: productToValues(product),
    mode: 'onBlur',
  });
  useAutoVariants(form);
  const steps = listingStepLabels(t);
  const [step, setStep] = useState(0);
  const [variant, setVariant] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'checking' | 'saving'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<BlockedViolation[]>([]);

  /** The AI check: true when clean; otherwise each finding is put where it can be fixed. */
  const passesModeration = async (values: ProductListingValues) => {
    setPhase('checking');
    const { moderateProductContent: result } = await graphqlRequest(
      ModerateProductContentDocument,
      { input: buildProductModerationInput(values) },
      { auth: true },
    );
    if (result.allowed) return true;
    const findings = result.violations.map((violation, index) => {
      const { stepIndex, path } = productViolationTarget(violation.field);
      if (path) {
        form.setError(path as 'product_name', { type: 'moderation', message: violation.message });
        if (path.startsWith(VARIANT_PATH)) setVariant(Number(path.split('.')[1]));
      }
      return {
        id: `${violation.field}-${index}`,
        message: violation.message,
        type: violation.type,
        stepIndex,
        stepTitle: String(steps[stepIndex]),
      };
    });
    setBlocked(findings);
    setStep(Math.min(...findings.map((finding) => finding.stepIndex)));
    return false;
  };

  const save = async (values: ProductListingValues) => {
    setPhase('saving');
    const input = {
      ...toSubmitInput(values, brandId),
      package_type: enumMember(PackageType, values.package_type, PackageType.Box),
      delivery_target: enumMember(
        ProductListingDeliveryTarget,
        values.delivery_target,
        ProductListingDeliveryTarget.Shiprocket,
      ),
    };
    if (product) {
      await graphqlRequest(UpdateProductListingDocument, { id: product.id, input }, { auth: true });
    } else {
      await graphqlRequest(SubmitProductListingDocument, { input }, { auth: true });
    }
  };

  /** Something on an earlier step is wrong: open that step rather than refuse in silence. */
  const showInvalid = (errors: ListingErrors) => {
    const bad = PRODUCT_LISTING_STEP_FIELDS.findIndex((fields) =>
      fields.some((name) => errors[name]),
    );
    setVariant(firstBadVariant(errors, variant));
    setStep(Math.max(0, bad));
  };

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      if (!(await passesModeration(values))) return;
      await save(values);
      onSaved();
    } catch (err) {
      setError(toErrorMessage(err, t('mweb.brandOrders.actionFailed')));
    } finally {
      setPhase('idle');
    }
  }, showInvalid);

  const next = async () => {
    const fields = PRODUCT_LISTING_STEP_FIELDS.slice(step, step + 1).flat();
    if (await form.trigger(fields)) setStep(step + 1);
    else setVariant(firstBadVariant(form.formState.errors, variant));
  };

  return {
    form,
    steps,
    step,
    variant,
    setVariant,
    phase,
    error,
    blocked,
    closeBlocked: () => setBlocked([]),
    /** From the blocked list to the step a finding sits on. */
    jumpTo: (index: number) => {
      setBlocked([]);
      setStep(index);
    },
    back: () => setStep(step - 1),
    next,
    submit,
  };
}

export type ListingFormState = ReturnType<typeof useListingForm>;
