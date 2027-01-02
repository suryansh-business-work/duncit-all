import { Box, ButtonBase, Card, LinearProgress, Stack, Typography } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { radii, spacing } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** The open step, numbered. */
  title: string;
  percent: number;
  /** What is wrong on any step, so it is seen while the sheet is closed. */
  messages: readonly string[];
  onOpen: () => void;
}

/** Where the wizard stands; a press opens every step. Native twin: brand-wizard/WizardProgressCard. */
export default function WizardProgressCard({ title, percent, messages, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card sx={{ borderRadius: `${radii.xl}px`, p: `${spacing.card}px` }}>
      <ButtonBase
        onClick={onOpen}
        aria-haspopup="dialog"
        data-testid="brand-wizard-all-steps"
        sx={{ width: '100%', minHeight: 44, justifyContent: 'space-between', textAlign: 'left', gap: `${spacing.md}px` }}
      >
        <Box component="span" sx={{ minWidth: 0 }}>
          <Typography component="span" variant="subtitle1" sx={{ display: 'block', fontWeight: 700 }}>
            {title}
          </Typography>
          <Typography component="span" variant="body2" sx={{ display: 'block', color: 'text.secondary' }}>
            {t('partners.brandWizard.progressAllSteps', { vars: { percent } })}
          </Typography>
        </Box>
        <ExpandMoreRoundedIcon />
      </ButtonBase>
      <LinearProgress
        variant="determinate"
        value={percent}
        aria-label={t('partners.brandWizard.progress', { vars: { percent } })}
        data-testid="brand-wizard-progress"
        sx={{ mt: `${spacing.sm}px`, height: 8, borderRadius: `${radii.pill}px` }}
      />
      <Stack role="status" data-testid="brand-wizard-progress-errors">
        {messages.map((message) => (
          <Typography key={message} variant="caption" sx={{ color: 'error.main', mt: `${spacing.xs}px` }}>
            {message}
          </Typography>
        ))}
      </Stack>
    </Card>
  );
}
