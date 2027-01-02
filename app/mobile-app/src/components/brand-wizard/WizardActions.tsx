import { XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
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

/** Back / Save draft / Next under the open step, Submit above them on Review and
 * Consent. The first step has nowhere to go back to, so Next takes the row.
 * Web twin: brand-wizard-page/WizardFooter. */
export function WizardActions(props: Readonly<Props>) {
  const { index, locked, busy, canSubmit } = props;
  const { t } = useTranslation();
  const key = BRAND_WIZARD_STEPS[index]?.key;
  const first = index === 0;
  const isLast = index === BRAND_WIZARD_STEPS.length - 1;
  const editing = !locked && !isLast;
  const submitStep = editing && (key === 'review' || key === 'consent');
  return (
    <YStack gap={spacing.sm}>
      {submitStep ? (
        <DuncitButton
          label={t('partners.brandWizard.submit')}
          size="lg"
          fullWidth
          disabled={busy || !canSubmit}
          testID="brand-wizard-submit"
          onPress={props.onSubmit}
        />
      ) : null}
      <XStack gap={spacing.md}>
        {first ? null : (
          <YStack flex={1}>
            <DuncitButton
              label={t('partners.brandWizard.back')}
              variant="outline"
              tone="neutral"
              size="lg"
              fullWidth
              disabled={busy}
              testID="brand-wizard-back"
              onPress={props.onBack}
            />
          </YStack>
        )}
        {editing ? (
          <YStack flex={first ? undefined : 1}>
            <DuncitButton
              label={t('partners.brandWizard.saveDraft')}
              variant="soft"
              size="lg"
              fullWidth={!first}
              loading={busy}
              testID="brand-wizard-save-draft"
              onPress={props.onSaveDraft}
            />
          </YStack>
        ) : null}
        <YStack flex={1}>
          {isLast ? (
            <DuncitButton
              label={t('partners.brandWizard.integration.goToBrand')}
              size="lg"
              fullWidth
              disabled={busy}
              testID="brand-wizard-finish"
              onPress={props.onFinish}
            />
          ) : (
            <DuncitButton
              label={t('partners.brandWizard.next')}
              variant={submitStep ? 'outline' : 'solid'}
              size="lg"
              fullWidth
              disabled={busy}
              testID="brand-wizard-next"
              onPress={props.onNext}
            />
          )}
        </YStack>
      </XStack>
    </YStack>
  );
}
