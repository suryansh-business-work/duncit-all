import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { ModerationBlockedDialog } from '@/components/create-pod/ModerationBlockedDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { useScrollTopOnChange } from '@/components/ScreenScroll';
import { StepProgressBar } from '@/components/StepProgressBar';
import { SurfaceCard } from '@/components/SurfaceCard';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useBrandPickups } from '@/hooks/useBrandPickups';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { AiChecking, AiCheckInfo } from './AiCheck';
import { CategoryStep } from './CategoryStep';
import { CommissionStep } from './CommissionStep';
import { DeliveryStep } from './DeliveryStep';
import { PreviewStep } from './PreviewStep';
import { ProductStep } from './ProductStep';
import { useListingForm } from './useListingForm';
import { VariantsStep } from './VariantsStep';

interface Props {
  brandId: string;
  /** The listing being edited; null for a new one. */
  product: BrandProduct | null;
  onSaved: () => void;
  onOpenPickups: () => void;
}

/**
 * The "Add Product" wizard, one step at a time: category, product, variants,
 * commission, delivery and a last look before it is sent for approval. Web
 * twin: ListProductsForm in `@duncit/brand-studio`.
 */
export function ListingForm({ brandId, product, onSaved, onOpenPickups }: Readonly<Props>) {
  const { t } = useTranslation();
  const state = useListingForm({ brandId, product, onSaved });
  const { form, steps, step, phase } = state;
  const desk = useBrandPickups(brandId);
  // Back from adding a pickup address: offer it.
  useRefetchOnFocus(desk.refetch, 'BrandProductEditor');
  useScrollTopOnChange(step);
  const label = String(steps[step]);
  const isLast = step === steps.length - 1;
  const busy = phase !== 'idle';
  const saveLabel = product
    ? t('partners.listProductsPage.updateListing')
    : t('partners.listProductsPage.submitForApproval');

  const bodies: ReactNode[] = [
    <CategoryStep key="category" form={form} />,
    <ProductStep key="product" form={form} />,
    <VariantsStep key="variants" state={state} />,
    <CommissionStep key="commission" form={form} />,
    <DeliveryStep key="delivery" form={form} desk={desk} onOpenPickups={onOpenPickups} />,
    <PreviewStep key="preview" values={form.getValues()} pickups={desk.pickups ?? []} />,
  ];

  return (
    <SurfaceCard gap={18} testID={`listing-step-${step}`}>
      <StepProgressBar steps={steps} current={step + 1} label={label} />
      <Text role="heading" fontSize={18} fontWeight="700" color="$color">
        {step + 1}. {label}
      </Text>
      <YStack gap={18}>{bodies[step]}</YStack>
      {phase === 'checking' ? <AiChecking /> : null}
      <FieldError message={state.error ?? undefined} testID="listing-error" />
      <XStack gap={10} flexWrap="wrap" alignItems="center">
        <DuncitButton
          label={t('partners.venueAvailabilityPage.back')}
          variant="ghost"
          tone="neutral"
          disabled={step === 0 || busy}
          testID="listing-back"
          onPress={state.back}
        />
        {isLast ? (
          <>
            <AiCheckInfo />
            <DuncitButton
              label={busy ? t('partners.listProductsPage.saving') : saveLabel}
              loading={busy}
              testID="listing-submit"
              onPress={() => fireAndForget(state.submit())}
            />
          </>
        ) : (
          <DuncitButton
            label={t('partners.venueAvailabilityPage.next')}
            testID="listing-next"
            onPress={() => fireAndForget(state.next())}
          />
        )}
      </XStack>
      <ModerationBlockedDialog
        violations={state.blocked}
        description={t('partners.listProductsPage.ourAiCheckFoundContentThat')}
        onJump={state.jumpTo}
        onClose={state.closeBlocked}
      />
    </SurfaceCard>
  );
}
