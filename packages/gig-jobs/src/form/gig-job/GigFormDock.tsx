import { Stack } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { useTranslation } from '@duncit/app-settings';
import { gigFormNextKey } from '@duncit/utils';

interface Props {
  step: number;
  editing: boolean;
  busy: boolean;
  onCancel: () => void;
  onPrevious: () => void;
}

const PILL = { borderRadius: 999, minHeight: 48 } as const;

/** Cancel or Back on the left, the way forward on the right, held at the bottom. */
export default function GigFormDock({ step, editing, busy, onCancel, onPrevious }: Readonly<Props>) {
  const { t } = useTranslation();
  const nextKey = gigFormNextKey(step);
  const done = editing ? t('gigJobs.form.submitEdit') : t('gigJobs.form.submitCreate');

  return (
    <Stack
      direction="row"
      spacing={1}
      sx={[floatingSurfaceSx, {
        position: 'sticky',
        bottom: FLOATING_BAR_BOTTOM,
        zIndex: 5,
        p: `${spacing.md}px`,
        transform: 'translateY(var(--duncit-bottom-nav-shift, 0px))',
        transition: (theme: Theme) => theme.transitions.create('transform', { duration: theme.transitions.duration.short }),
      }]}
    >
      <DuncitButton onClick={step === 0 ? onCancel : onPrevious} disabled={busy} sx={PILL}>
        {step === 0 ? t('gigJobs.form.cancel') : t('gigJobs.form.previous')}
      </DuncitButton>
      <DuncitButton
        type="submit"
        variant="contained"
        loading={busy}
        disabled={busy}
        data-testid="gig-form-submit"
        sx={{ ...PILL, flex: 1 }}
      >
        {nextKey ? t(nextKey) : done}
      </DuncitButton>
    </Stack>
  );
}
