import { Typography } from '@mui/material';

/** The small capital label over a group of rows. Native twin: components/GroupLabel. */
export default function GroupLabel({ title, testId }: Readonly<{ title: string; testId?: string }>) {
  return (
    <Typography
      data-testid={testId}
      component="h2"
      sx={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'text.secondary', px: 0.5 }}
    >
      {title}
    </Typography>
  );
}
