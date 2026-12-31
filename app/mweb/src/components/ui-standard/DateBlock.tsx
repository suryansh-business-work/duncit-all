import { Box, Typography } from '@mui/material';

/**
 * A ticket's date: the day over the short month, on a soft square. The card
 * around it speaks the whole date, so this stays out of the screen reader's
 * way. Native twin: DateBlock.
 */
export default function DateBlock({ day, month, testId }: Readonly<{ day: string; month: string; testId?: string }>) {
  return (
    <Box
      aria-hidden
      data-testid={testId}
      sx={{
        width: 48,
        height: 48,
        flex: '0 0 auto',
        borderRadius: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'action.hover',
      }}
    >
      <Typography component="span" sx={{ fontSize: 18, fontWeight: 700, lineHeight: '24px', color: 'accent.main' }}>
        {day}
      </Typography>
      <Typography
        component="span"
        sx={{ fontSize: 11, fontWeight: 700, lineHeight: '14px', color: 'text.secondary', textTransform: 'uppercase' }}
      >
        {month}
      </Typography>
    </Box>
  );
}
