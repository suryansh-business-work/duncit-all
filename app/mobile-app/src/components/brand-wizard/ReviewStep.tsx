import { Text, XStack, YStack } from 'tamagui';
import { brandAccountsReady, brandReviewSections, brandStepLabels } from '@duncit/forms/schemas';
import type { BrandStepState, BrandWizardStepKey } from '@duncit/utils';

import { Fact } from '@/components/brand-returns/ReturnDetailSections';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandWizardFormApi } from './useBrandWizardForm';
import { WizardNote } from './WizardNote';

interface Props {
  form: BrandWizardFormApi;
  brand: WizardBrand | null;
  states: BrandStepState[];
  locked: boolean;
  onJump: (key: BrandWizardStepKey) => void;
}

/** Everything at a glance, an Edit per section, and what still blocks submission. Web twin: ReviewStep. */
export function ReviewStep({ form, brand, states, locked, onJump }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = brandStepLabels(t);
  const ready = brandAccountsReady(brand?.shipping_mode, brand?.integrations ?? undefined);
  // Integration is owed for going live, not for submission: never listed as blocking.
  const blocking = states.filter(
    (state) => state.key !== 'integration' && state.required && !state.complete,
  );
  return (
    <>
      <Text fontSize={13} color="$muted">
        {t('partners.brandWizard.review.intro')}
      </Text>
      <WizardNote
        tone={ready ? 'success' : 'info'}
        text={t(
          ready
            ? 'partners.brandWizard.review.integrationsOk'
            : 'partners.brandWizard.review.integrationsMissing',
        )}
        testID="brand-review-integrations"
      />
      {blocking.length > 0 ? (
        <WizardNote
          tone="warning"
          title={t('partners.brandWizard.blockedTitle')}
          text={t('partners.brandWizard.blockedIntro')}
          testID="brand-review-blocked"
        >
          {blocking.map((state) => (
            <Text key={state.key} fontSize={13} color="$color">
              {labels[state.key]}
            </Text>
          ))}
        </WizardNote>
      ) : null}
      {brandReviewSections(t, form.getValues()).map(({ key, rows }) => (
        <YStack key={key} gap={8} testID={`brand-review-${key}`}>
          <XStack alignItems="center" gap={8} minHeight={44}>
            <Text role="heading" flex={1} fontSize={15} fontWeight="700" color="$color">
              {labels[key]}
            </Text>
            {locked ? null : (
              <DuncitButton
                label={t('partners.brandWizard.review.edit')}
                accessibilityLabel={`${t('partners.brandWizard.review.edit')}, ${labels[key]}`}
                variant="ghost"
                size="sm"
                testID={`brand-review-edit-${key}`}
                onPress={() => onJump(key)}
              />
            )}
          </XStack>
          <SurfaceCard gap={10}>
            {rows.map((row) => (
              <Fact
                key={row.label}
                split
                label={row.label}
                value={row.value || t('partners.brandWizard.review.notProvided')}
              />
            ))}
          </SurfaceCard>
        </YStack>
      ))}
    </>
  );
}
