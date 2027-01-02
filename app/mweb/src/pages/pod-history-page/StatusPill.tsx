import { Box } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';

export type PillTone = 'success' | 'primary' | 'warning' | 'default';

const INK: Record<PillTone, string> = {
  success: 'success.main',
  primary: 'primary.main',
  warning: 'warning.main',
  default: 'text.primary',
};

interface Props {
  label: string;
  tone?: PillTone;
  /** On a photo the pill sits on the page ground; in a row on the soft one. */
  onPhoto?: boolean;
  testId?: string;
}

/** A booking's state in its own colour. Native twin: StatusPill. */
export default function StatusPill({ label, tone = 'default', onPhoto = false, testId }: Readonly<Props>) {
  return (
    <Box
      component="span"
      data-testid={testId}
      sx={{
        display: 'inline-block',
        height: onPhoto ? 28 : 24,
        lineHeight: onPhoto ? '28px' : '24px',
        px: onPhoto ? `${spacing.md}px` : '10px',
        borderRadius: `${radii.pill}px`,
        bgcolor: onPhoto ? 'background.default' : 'action.hover',
        color: INK[tone],
        fontSize: onPhoto ? 13 : 12,
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </Box>
  );
}
