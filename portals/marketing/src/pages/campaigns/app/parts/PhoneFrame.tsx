import type { ReactNode } from 'react';
import { Box } from '@mui/material';

interface Props {
  /** What is shown on it, for a screen reader. */
  label: string;
  children: ReactNode;
}

/** Its width in theme spacing units. */
const WIDTH = 36;

/** A phone, with what a member sees on its screen. Nothing on it can be pressed. */
export default function PhoneFrame({ label, children }: Readonly<Props>) {
  return (
    <Box
      component="section"
      aria-label={label}
      sx={{ width: (theme) => theme.spacing(WIDTH), maxWidth: '100%', aspectRatio: '9 / 17', mx: 'auto', p: 0.75, borderRadius: 6, bgcolor: 'grey.900', boxShadow: 8 }}
    >
      <Box sx={{ position: 'relative', height: '100%', overflow: 'hidden', borderRadius: 5, bgcolor: 'background.default' }}>{children}</Box>
    </Box>
  );
}
