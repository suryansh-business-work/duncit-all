import { Box, ButtonBase, Typography } from '@mui/material';

const STAT_SX = { flex: 1, textAlign: 'center', py: 1, borderRadius: 2 } as const;

const compact = (value: number) =>
  new Intl.NumberFormat(undefined, { notation: value > 999 ? 'compact' : 'standard' }).format(value);

/** One count beside the profile photo; a button when it opens a list. */
export default function ProfileStat({
  label,
  value,
  onClick,
  testId,
}: Readonly<{ label: string; value: number; onClick?: () => void; testId: string }>) {
  const content = (
    <>
      <Typography component="span" sx={{ display: 'block', fontSize: 18, fontWeight: 700, lineHeight: '20px' }}>
        {compact(value)}
      </Typography>
      <Typography component="span" sx={{ display: 'block', fontSize: 12, lineHeight: '20px', color: 'text.secondary' }} noWrap>
        {label}
      </Typography>
    </>
  );
  // A tappable stat is a real button, so the keyboard reaches it (WCAG 2.1.1).
  if (onClick) {
    return (
      <ButtonBase data-testid={testId} onClick={onClick} sx={{ ...STAT_SX, flexDirection: 'column' }}>
        {content}
      </ButtonBase>
    );
  }
  return (
    <Box data-testid={testId} sx={STAT_SX}>
      {content}
    </Box>
  );
}
