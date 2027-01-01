import type { ReactNode } from 'react';
import { Box, ButtonBase, Card, CardContent, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

/**
 * One part of the home: its heading above its card, or inside it with
 * `titleInside` (the figures card). Without a title it is just the card.
 */
export function HomeCard({ title, titleInside = false, testId, children }: Readonly<{ title?: string; titleInside?: boolean; testId: string; children: ReactNode }>) {
  const heading = title ? (
    <Typography component="h2" sx={{ fontSize: titleInside ? 16 : 18, fontWeight: 700 }}>
      {title}
    </Typography>
  ) : null;
  return (
    <Stack component="section" spacing={1.5} data-testid={testId}>
      {titleInside ? null : heading}
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={titleInside ? 1 : 0}>
            {titleInside ? heading : null}
            {children}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

/** One line of the home that opens its page: an icon, what it says and a chevron. */
export function HomeRow({ icon, text, testId, onOpen }: Readonly<{ icon: ReactNode; text: string; testId: string; onOpen: () => void }>) {
  return (
    <ButtonBase data-testid={testId} onClick={onOpen} sx={{ width: '100%', minHeight: 64, gap: 2, textAlign: 'left', '& + &': { borderTop: 1, borderColor: 'divider' } }}>
      <Box aria-hidden sx={{ width: 40, height: 40, flex: '0 0 auto', borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'action.hover', color: 'primary.main', '& svg': { fontSize: 20 } }}>
        {icon}
      </Box>
      <Typography sx={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600 }}>{text}</Typography>
      <ChevronRightIcon aria-hidden sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}
