import { Box, Typography } from '@mui/material';

interface Props {
  label: string;
  value: string | number;
  /** The figure the owner reads first. */
  strong?: boolean;
  testId: string;
}

/** One figure on a report card: its name over its value. */
export default function Figure({ label, value, strong, testId }: Readonly<Props>) {
  return (
    <Box sx={{ minWidth: 120, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }} data-testid={testId}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant={strong ? 'h5' : 'h6'} component="p" sx={{ fontWeight: strong ? 800 : 700 }}>
        {value}
      </Typography>
    </Box>
  );
}
