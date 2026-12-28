import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import type { WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { WizardNote } from './WizardNote';

interface Props {
  brand: WizardBrand | null;
  percent: number;
  busy: boolean;
  onWithdraw: (brandId: string) => Promise<unknown>;
}

/** The progress line and the one note a brand's status earns. Web twin: BrandWizardAlerts. */
export function WizardStatus({ brand, percent, busy, onWithdraw }: Readonly<Props>) {
  const { t } = useTranslation();
  const progress = t('partners.brandWizard.progress', { vars: { percent } });
  return (
    <YStack gap={14}>
      <YStack gap={6} testID="brand-wizard-progress">
        <Text fontSize={14} fontWeight="700" color="$color">
          {progress}
        </Text>
        <YStack
          role="progressbar"
          aria-label={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          height={8}
          borderRadius={999}
          overflow="hidden"
          backgroundColor="$borderColor"
        >
          <YStack height={8} width={`${percent}%`} borderRadius={999} backgroundColor="$primary" />
        </YStack>
      </YStack>
      {brand?.status === EcommBrandStatus.Submitted ? (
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
      {brand?.status === EcommBrandStatus.Approved ? (
        <WizardNote
          tone="success"
          text={t('partners.brandWizard.approvedLocked')}
          testID="brand-wizard-approved"
        />
      ) : null}
      {brand?.status === EcommBrandStatus.Rejected ? (
        <WizardNote
          tone="error"
          text={t('partners.brandWizard.rejected', { vars: { notes: brand.reviewer_notes } })}
          testID="brand-wizard-rejected"
        />
      ) : null}
    </YStack>
  );
}
