import { Chip, List, ListItem, ListItemText, Stack } from '@mui/material';

import type { Tone } from '../labels';

export interface CheckResultRow {
  key: string;
  tone: Tone;
  statusText: string;
  title: string;
  detail: string;
}

/** Check outcomes with a coloured status chip, announced to screen readers when they change. */
export default function CheckResults({ rows, label, testId }: Readonly<{ rows: readonly CheckResultRow[]; label: string; testId: string }>) {
  return (
    <List dense aria-label={label} aria-live="polite" data-testid={testId}>
      {rows.map((row) => (
        <ListItem key={row.key} divider>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', width: '100%' }}>
            <Chip size="small" label={row.statusText} color={row.tone} sx={{ minWidth: 72 }} />
            <ListItemText primary={row.title} secondary={row.detail || undefined} />
          </Stack>
        </ListItem>
      ))}
    </List>
  );
}
