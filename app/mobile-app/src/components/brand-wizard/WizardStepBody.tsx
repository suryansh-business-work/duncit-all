import type { BrandWizardStepKey } from '@duncit/utils';

import type { WizardBrand } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import { CategoriesStep } from './CategoriesStep';
import { ConsentStep } from './ConsentStep';
import { DocumentsStep } from './DocumentsStep';
import { IntegrationStep } from './IntegrationStep';
import { MediaStep } from './MediaStep';
import { ReviewStep } from './ReviewStep';
import { TextStep } from './TextStep';
import type { BrandWizardFormState } from './useBrandWizardForm';
import { WizardNote } from './WizardNote';

interface Props {
  step: BrandWizardStepKey;
  brand: WizardBrand | null;
  state: BrandWizardFormState;
  locked: boolean;
  onJump: (key: BrandWizardStepKey) => void;
  onChanged: () => void;
}

/** The open step. Consent and Integration work on a saved brand, which every earlier step makes. */
export function WizardStepBody({ step, brand, state, locked, onJump, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { form, states, say } = state;
  switch (step) {
    case 'categories':
      return <CategoriesStep form={form} locked={locked} />;
    case 'media':
      return <MediaStep form={form} locked={locked} />;
    case 'documents':
      return <DocumentsStep form={form} locked={locked} />;
    case 'review':
      return (
        <ReviewStep form={form} brand={brand} states={states} locked={locked} onJump={onJump} />
      );
    case 'consent':
      return brand && <ConsentStep brand={brand} locked={locked} say={say} onChanged={onChanged} />;
    case 'integration':
      return brand && <IntegrationStep brand={brand} say={say} onChanged={onChanged} />;
    case 'payout': {
      const connected = brand?.integrations?.razorpay.connected === true;
      return (
        <>
          <TextStep step={step} control={form.control} locked={locked} />
          <WizardNote
            tone={connected ? 'success' : 'info'}
            title={t('partners.brandWizard.payout.razorpayTitle')}
            text={t(
              connected
                ? 'partners.brandWizard.payout.razorpayConnected'
                : 'partners.brandWizard.payout.razorpayPending',
            )}
            testID="brand-wizard-razorpay-confirmation"
          />
        </>
      );
    }
    default:
      return <TextStep step={step} control={form.control} locked={locked} />;
  }
}
