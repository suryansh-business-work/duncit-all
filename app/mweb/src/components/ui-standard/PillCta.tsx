import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { DuncitButton } from '@duncit/buttons';

interface Props {
  label: string;
  onClick: () => void;
  /** `primary`: the accent fill. `ink`: the text colour as the fill — reads on any card tint. */
  tone?: 'primary' | 'ink';
  testId?: string;
}

/**
 * The standard's call to action: a 40px pill with a trailing arrow. Native
 * twin: the same pill (DuncitButton + arrow).
 */
export default function PillCta({ label, onClick, tone = 'primary', testId }: Readonly<Props>) {
  const inkSx =
    tone === 'ink'
      ? {
          bgcolor: 'text.primary',
          color: 'background.default',
          '&:hover': { bgcolor: 'text.primary', opacity: 0.92 },
        }
      : null;
  return (
    <DuncitButton
      data-testid={testId}
      variant="contained"
      onClick={onClick}
      endIcon={<ArrowForwardRoundedIcon />}
      sx={{ minHeight: 40, height: 40, px: 2, fontSize: 14, fontWeight: 600, alignSelf: 'flex-start', ...inkSx }}
    >
      {label}
    </DuncitButton>
  );
}
