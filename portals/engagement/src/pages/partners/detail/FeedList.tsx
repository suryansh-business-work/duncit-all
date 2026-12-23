import type { ReactNode } from 'react';
import { List, ListItem, ListItemText, Stack, Typography } from '@mui/material';

export interface FeedItem {
  id: string;
  primary: ReactNode;
  secondary?: ReactNode;
  /** Shown at the end of the row (a chip, a count, a link). */
  end?: ReactNode;
}

interface Props {
  title: string;
  items: readonly FeedItem[];
  empty: string;
  testId: string;
}

/** A titled list of what happened, newest first, or a line saying there is nothing. */
export default function FeedList({ title, items, empty, testId }: Readonly<Props>) {
  return (
    <Stack spacing={0.5} component="section" aria-label={title} data-testid={testId}>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      {items.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`${testId}-empty`}>
          {empty}
        </Typography>
      ) : (
        <List dense disablePadding>
          {items.map((item) => (
            <ListItem key={item.id} disableGutters divider secondaryAction={item.end}>
              <ListItemText primary={item.primary} secondary={item.secondary} slotProps={{ primary: { sx: { wordBreak: 'break-word' } } }} />
            </ListItem>
          ))}
        </List>
      )}
    </Stack>
  );
}
