import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import type { WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { WizardNote } from './WizardNote';

interface Props {
  brand: WizardBrand | null;
  busy: boolean;
  onWithdraw: (brandId: string) => Promise<unknown>;
}

/** The one note a brand's status earns. Web twin: BrandWizardAlerts. */
export function WizardStatus({ brand, busy, onWithdraw }: Readonly<Props>) {
  const { t } = useTranslation();
  // Nothing at all for a draft: an empty box would still take the wizard's gap.
  if (!brand || brand.status === EcommBrandStatus.Draft) return null;
  return (
    <YStack gap={14}>
      {brand.status === EcommBrandStatus.Submitted ? (
        <WizardNote
          tone="info"
          text={t('partners.brandWizard.underReview')}
          testID="brand-wizard-under-review"
        >
          <DuncitButton
            label={t('partners.brandWizard.withdraw')}
            variant="outline"
            size="sm"
            disabled={busy}
            testID="brand-wizard-withdraw"
            onPress={() => fireAndForget(onWithdraw(brand.id))}
          />
        </WizardNote>
      ) : null}
      {brand.status === EcommBrandStatus.Approved ? (
        <WizardNote
          tone="success"
          text={t('partners.brandWizard.approvedLocked')}
          testID="brand-wizard-approved"
        />
      ) : null}
      {brand.status === EcommBrandStatus.Rejected ? (
        <WizardNote
          tone="error"
          text={t('partners.brandWizard.rejected', { vars: { notes: brand.reviewer_notes } })}
          testID="brand-wizard-rejected"
        />
      ) : null}
    </YStack>
  );
}
