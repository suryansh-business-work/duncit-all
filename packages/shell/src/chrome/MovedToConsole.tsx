import { useEffect } from 'react';
import { Link, Stack, Typography } from '@mui/material';
import { useLocation } from 'react-router';

export interface MovedToConsoleProps {
  /** The console the screen moved to, as an origin (`https://loyalty.duncit.com`). */
  origin: string;
  /** Its address there. Left out, the screen kept the path it was opened on. */
  to?: string;
  /** The line shown while the browser follows, already translated. */
  notice: string;
  /** The link for anyone whose browser does not follow, already translated. */
  linkLabel: string;
}

/**
 * A screen that moved to another console. An old bookmark lands here and is sent
 * on to the same screen there — query string included, so a bookmarked filter
 * survives. The link is for the moment before the browser follows, and for
 * anyone whose browser does not.
 */
export function MovedToConsole({ origin, to, notice, linkLabel }: Readonly<MovedToConsoleProps>) {
  const { pathname, search } = useLocation();
  const target = `${origin}${to ?? pathname}${search}`;

  useEffect(() => {
    globalThis.location.replace(target);
  }, [target]);

  return (
    <Stack spacing={1} sx={{ p: 3 }} role="status">
      <Typography variant="body1">{notice}</Typography>
      <Link href={target}>{linkLabel}</Link>
    </Stack>
  );
}
