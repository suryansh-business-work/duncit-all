import type { ReactNode } from 'react';
import { ButtonBase, Card, CardContent, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

/** One titled card of the home; without a title it is just its row. */
export function HomeCard({ title, testId, children }: Readonly<{ title?: string; testId: string; children: ReactNode }>) {
  return (
    <Card variant="outlined" data-testid={testId}>
      <CardContent>
        <Stack spacing={title ? 1 : 0}>
          {title ? (
            <Typography component="h2" sx={{ fontSize: 16, fontWeight: 700 }}>
              {title}
            </Typography>
          ) : null}
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}

/** One line of the home that opens its page: an icon, what it says and a chevron. */
export function HomeRow({ icon, text, testId, onOpen }: Readonly<{ icon: ReactNode; text: string; testId: string; onOpen: () => void }>) {
  return (
    <ButtonBase data-testid={testId} onClick={onOpen} sx={{ width: '100%', minHeight: 48, gap: 1.5, textAlign: 'left', '& > svg:first-of-type': { color: 'primary.main' } }}>
      {icon}
      <Typography sx={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600 }}>{text}</Typography>
      <ChevronRightIcon aria-hidden sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}
