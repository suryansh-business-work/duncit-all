import { createContext, useContext, type ReactNode } from 'react';
import { Card, CardContent, Stack, Typography } from '@mui/material';

/** `console` is the portals' outlined card; `member` is the mWeb look, a small
 * capital label over a plain card (the native twin's). */
export type ClubHostAppearance = 'console' | 'member';

export const ClubHostAppearanceContext = createContext<ClubHostAppearance>('console');

const LABEL_SX = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: 'text.secondary',
  px: 0.5,
} as const;

interface Props {
  title: string;
  testId?: string;
  children: ReactNode;
}

/** One titled block of the host page, drawn for the surface it is on. */
export default function HostSection({ title, testId, children }: Readonly<Props>) {
  const member = useContext(ClubHostAppearanceContext) === 'member';
  if (member) {
    return (
      <Stack spacing={1} data-testid={testId}>
        <Typography component="h2" sx={LABEL_SX}>
          {title}
        </Typography>
        <Card>
          <CardContent>
            <Stack spacing={1.5}>{children}</Stack>
          </CardContent>
        </Card>
      </Stack>
    );
  }
  return (
    <Card variant="outlined" data-testid={testId}>
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 800 }}>
            {title}
          </Typography>
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}
