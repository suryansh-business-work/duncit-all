import type { ReactNode } from 'react';
import { Box, Stack } from '@mui/material';
import { dock, spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { APP_SHELL_MAX_WIDTH } from '../../../app/appLayout';
import { useTranslation } from '../../../i18n/useTranslation';

interface Props {
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  /** A paid pod has no fresh projection that says viable — Create Pod stays disabled until it does. */
  submitDisabled?: boolean;
  /** Names the next step on the Next button ("Next: Money"); plain "Next" without it. */
  nextLabel?: string;
  /** Why the step cannot go on yet (StepBlockedNotice), shown above the buttons. */
  notice?: ReactNode;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
}

/** Pinned Back / Next (or Create Pod) action bar: the bottom menu's floating,
 * rounded surface, standing above the menu (--duncit-bottom-nav-height) so the
 * actions are never hidden behind it. Back is a soft pill, the green pill is the step's action, and a
 * blocked step's notice sits right above them. Native twin: StepperActions. */
export default function StepFooterBar({
  isFirst,
  isLast,
  busy,
  submitDisabled = false,
  nextLabel,
  notice,
  onBack,
  onNext,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const lastLabel = busy ? t('mweb.createPod.creating') : t('mweb.createPod.createPod');
  const primaryLabel = isLast ? lastLabel : (nextLabel ?? t('mweb.createPod.next'));
  const primaryDisabled = busy || (isLast && submitDisabled);
  return (
    <Box
      data-testid="create-pod-footer-bar"
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: FLOATING_BAR_BOTTOM,
        zIndex: (theme) => theme.zIndex.appBar + 1,
        px: `${dock.inset}px`,
        pointerEvents: 'none',
      }}
    >
      <Box
        sx={[
          floatingSurfaceSx,
          { maxWidth: APP_SHELL_MAX_WIDTH, mx: 'auto', boxSizing: 'border-box', p: `${spacing.md}px`, pointerEvents: 'auto' },
        ]}
      >
        {notice}
        <Stack direction="row" spacing={1.25}>
          {/* Step 1 has nowhere to go back to, so it shows no Back at all. */}
          {isFirst ? null : (
            <DuncitButton
              data-testid="create-pod-back"
              color="inherit"
              size="large"
              fullWidth
              disabled={busy}
              onClick={onBack}
              sx={{ flex: 1, bgcolor: 'action.hover' }}
            >
              {t('mweb.createPod.back')}
            </DuncitButton>
          )}
          <DuncitButton
            data-testid="create-pod-submit"
            variant="contained"
            size="large"
            fullWidth
            disabled={primaryDisabled}
            onClick={isLast ? onSubmit : onNext}
            sx={{ flex: 2 }}
          >
            {primaryLabel}
          </DuncitButton>
        </Stack>
      </Box>
    </Box>
  );
}
