import { useMemo, type ReactNode } from 'react';
import { ThemeProvider, useTheme } from '@mui/material/styles';
import { withPhoneLook } from './phoneTheme';

/** A Venue Smart tool under the phone look; it adds no element and changes nothing on a desktop. */
export default function PhoneLook({ children }: Readonly<{ children: ReactNode }>) {
  const outer = useTheme();
  const theme = useMemo(() => withPhoneLook(outer), [outer]);
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
