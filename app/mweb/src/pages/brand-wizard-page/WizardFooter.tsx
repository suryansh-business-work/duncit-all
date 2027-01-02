import { Stack } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { useTranslation } from '../../i18n/useTranslation';
import type { BrandWizardFrameProps } from './frame.types';

/** Back / Save draft / Next under the open step, Submit above them on Review and
 * Consent. The first step has nowhere to go back to, so Next takes the row.
 * Native twin: brand-wizard/WizardActions. */
export default function WizardFooter(props: Readonly<BrandWizardFrameProps['actions']>) {
  const { index, total, stepKey, locked, busy, canSubmit } = props;
  const { t } = useTranslation();
  const first = index === 0;
  const isLast = index === total - 1;
  const editing = !locked && !isLast;
  const submitStep = editing && (stepKey === 'review' || stepKey === 'consent');
  return (
    <Stack
      spacing={`${spacing.sm}px`}
      data-testid="brand-wizard-footer"
      sx={[floatingSurfaceSx, { position: 'sticky', bottom: FLOATING_BAR_BOTTOM, zIndex: 5, p: `${spacing.md}px` }]}
    >
      {submitStep ? (
        <DuncitButton variant="contained" size="large" fullWidth disabled={busy || !canSubmit} onClick={props.onSubmit} data-testid="brand-wizard-submit">
          {t('partners.brandWizard.submit')}
        </DuncitButton>
      ) : null}
      <Stack direction="row" spacing={`${spacing.md}px`}>
        {first ? null : (
          <DuncitButton variant="outlined" color="inherit" size="large" fullWidth disabled={busy} onClick={props.onBack} data-testid="brand-wizard-back">
            {t('partners.brandWizard.back')}
          </DuncitButton>
        )}
        {editing ? (
          <DuncitButton variant="text" size="large" fullWidth={!first} loading={busy} onClick={props.onSaveDraft} data-testid="brand-wizard-save-draft" sx={{ bgcolor: 'action.selected', flexShrink: 0 }}>
            {t('partners.brandWizard.saveDraft')}
          </DuncitButton>
        ) : null}
        {isLast ? (
          <DuncitButton variant="contained" size="large" fullWidth disabled={busy} onClick={props.onFinish} data-testid="brand-wizard-finish">
            {t('partners.brandWizard.integration.goToBrand')}
          </DuncitButton>
        ) : (
          <DuncitButton variant={submitStep ? 'outlined' : 'contained'} size="large" fullWidth disabled={busy} onClick={props.onNext} data-testid="brand-wizard-next">
            {t('partners.brandWizard.next')}
          </DuncitButton>
        )}
      </Stack>
    </Stack>
  );
}
