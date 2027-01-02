import { List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import { spacing } from '@duncit/auth-tokens';
import { brandStepLabels, type BrandStepProblems } from '@duncit/forms/schemas';
import { BRAND_WIZARD_STEPS, type BrandStepState } from '@duncit/utils';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  open: boolean;
  title: string;
  activeStep: number;
  states: BrandStepState[];
  problems: BrandStepProblems;
  /** An approved or submitted brand may be read in any order. */
  locked: boolean;
  onClose: () => void;
  onOpenStep: (index: number) => void;
}

const statusKey = (state: BrandStepState) => {
  if (state.complete) return 'partners.brandWizard.stepDone';
  return state.required ? 'partners.brandWizard.stepPending' : 'partners.brandWizard.stepOptional';
};

const stepIcon = (complete: boolean, wrong: boolean) => {
  if (wrong) return <ErrorOutlineRoundedIcon color="error" />;
  return complete ? <CheckCircleRoundedIcon color="success" /> : <RadioButtonUncheckedRoundedIcon color="disabled" />;
};

/** Every step with where it stands. A finished step, an earlier one or one with a
 * problem opens on a press. Native twin: brand-wizard/WizardStepSheet. */
export default function WizardStepSheet({ open, title, activeStep, states, problems, locked, onClose, onOpenStep }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = brandStepLabels(t);
  return (
    <ResponsiveDialog open={open} onClose={onClose} title={title} maxWidth="xs" testId="brand-wizard-step-sheet">
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: `${spacing.sm}px` }}>
        {t('partners.brandWizard.intro')}
      </Typography>
      <List disablePadding data-testid="brand-wizard-steps">
        {states.map((state, index) => {
          const { key } = BRAND_WIZARD_STEPS[index]!;
          const messages = problems[key];
          const wrong = messages.length > 0;
          const current = index === activeStep;
          const openable = !current && (locked || wrong || index < activeStep || state.complete);
          return (
            <ListItemButton
              key={key}
              divider={index < states.length - 1}
              selected={current}
              disabled={!openable && !current}
              aria-current={current ? 'step' : undefined}
              onClick={openable ? () => onOpenStep(index) : undefined}
              data-testid={`brand-wizard-step-${key}`}
              sx={{ minHeight: 52, '&.Mui-disabled': { opacity: 1 } }}
            >
              <ListItemIcon>{stepIcon(state.complete, wrong)}</ListItemIcon>
              <ListItemText
                primary={labels[key]}
                secondary={messages.join(' ') || undefined}
                slotProps={{ secondary: { sx: { color: 'error.main' } } }}
              />
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t(statusKey(state))}
              </Typography>
            </ListItemButton>
          );
        })}
      </List>
    </ResponsiveDialog>
  );
}
