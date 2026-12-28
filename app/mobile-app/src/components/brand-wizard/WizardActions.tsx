import { XStack } from 'tamagui';
import { BRAND_WIZARD_STEPS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  index: number;
  locked: boolean;
  busy: boolean;
  /** Every review step is done (consent signed), so the server would accept a submission. */
  canSubmit: boolean;
  onBack: () => void;
  onSaveDraft: () => void;
  onNext: () => void;
  onSubmit: () => void;
  /** Open the brand: offered on the last step (Integration), which saves itself. */
  onFinish: () => void;
}

/** Back / Save draft / Next under the open step, and Submit on Review and Consent. Web twin: BrandStepActions. */
export function WizardActions(props: Readonly<Props>) {
  const { index, locked, busy, canSubmit } = props;
  const { t } = useTranslation();
  const key = BRAND_WIZARD_STEPS[index]?.key;
  const isLast = index === BRAND_WIZARD_STEPS.length - 1;
  const editing = !locked && !isLast;
  const submitStep = editing && (key === 'review' || key === 'consent');
  return (
    <XStack gap={10} flexWrap="wrap">
      <DuncitButton
        label={t('partners.brandWizard.back')}
        variant="ghost"
        tone="neutral"
        disabled={index === 0 || busy}
        testID="brand-wizard-back"
        onPress={props.onBack}
      />
      {editing ? (
        <DuncitButton
          label={t('partners.brandWizard.saveDraft')}
          variant="outline"
          loading={busy}
          testID="brand-wizard-save-draft"
          onPress={props.onSaveDraft}
        />
      ) : null}
      {isLast ? (
        <DuncitButton
          label={t('partners.brandWizard.integration.goToBrand')}
          disabled={busy}
          testID="brand-wizard-finish"
          onPress={props.onFinish}
        />
      ) : (
        <DuncitButton
          label={t('partners.brandWizard.next')}
          variant={submitStep ? 'outline' : 'solid'}
          disabled={busy}
          testID="brand-wizard-next"
          onPress={props.onNext}
        />
      )}
      {submitStep ? (
        <DuncitButton
          label={t('partners.brandWizard.submit')}
          disabled={busy || !canSubmit}
          testID="brand-wizard-submit"
          onPress={props.onSubmit}
        />
      ) : null}
    </XStack>
  );
}
