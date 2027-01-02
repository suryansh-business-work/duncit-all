import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { ModerationBlockedDialog } from '@/components/create-pod/ModerationBlockedDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { PinnedScroll } from '@/components/PinnedScroll';
import { useScrollTopOnChange } from '@/components/ScreenScroll';
import { StepProgressBar } from '@/components/StepProgressBar';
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
  /** What follows the wizard on the same scroll: a saved listing's reviews. */
  below?: ReactNode;
}

/**
 * The "Add Product" wizard, one step at a time: category, product, variants,
 * commission, delivery and a last look before it is sent for approval. Web
 * twin: ListProductsForm in `@duncit/brand-studio`.
 */
export function ListingForm({ brandId, product, onSaved, onOpenPickups, below }: Readonly<Props>) {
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

  const actions = (
    <>
      {isLast ? <AiCheckInfo /> : null}
      <XStack gap={12}>
        <YStack flex={1}>
          <DuncitButton
            label={t('partners.venueAvailabilityPage.back')}
            variant="outline"
            tone="neutral"
            size="lg"
            fullWidth
            disabled={step === 0 || busy}
            testID="listing-back"
            onPress={state.back}
          />
        </YStack>
        <YStack flex={1}>
          {isLast ? (
            <DuncitButton
              label={busy ? t('partners.listProductsPage.saving') : saveLabel}
              size="lg"
              fullWidth
              loading={busy}
              testID="listing-submit"
              onPress={() => fireAndForget(state.submit())}
            />
          ) : (
            <DuncitButton
              label={t('partners.venueAvailabilityPage.next')}
              size="lg"
              fullWidth
              testID="listing-next"
              onPress={() => fireAndForget(state.next())}
            />
          )}
        </YStack>
      </XStack>
    </>
  );

  return (
    <PinnedScroll barTestID="listing-bar" bar={actions}>
      <YStack gap={18} testID={`listing-step-${step}`}>
        <YStack gap={8}>
          <XStack alignItems="center" justifyContent="space-between" gap={12}>
            <Text role="heading" flex={1} fontSize={18} fontWeight="700" color="$color">
              {step + 1}. {label}
            </Text>
            <Text fontSize={13} color="$muted" testID="listing-step-count">
              {t('mweb.createPod.stepCounter', { vars: { step: step + 1, total: steps.length } })}
            </Text>
          </XStack>
          <StepProgressBar steps={steps} current={step + 1} label={label} />
        </YStack>
        <YStack gap={18}>{bodies[step]}</YStack>
        {phase === 'checking' ? <AiChecking /> : null}
        <FieldError message={state.error ?? undefined} testID="listing-error" />
      </YStack>
      {below}
      <ModerationBlockedDialog
        violations={state.blocked}
        description={t('partners.listProductsPage.ourAiCheckFoundContentThat')}
        onJump={state.jumpTo}
        onClose={state.closeBlocked}
      />
    </PinnedScroll>
  );
}
