import { Fragment, type ReactNode } from 'react';
import { Card, Divider, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import type { ClubWaView } from '@duncit/forms/schemas';

export interface HubRow {
  view: ClubWaView;
  icon: ReactNode;
  label: string;
  /** A line under the label that sums up what is behind it. */
  caption?: string;
}

interface Props {
  rows: readonly HubRow[];
  onOpen: (view: ClubWaView) => void;
}

/** Doors into the hub's pages, as one list card with a hairline between rows. */
export default function HubList({ rows, onOpen }: Readonly<Props>) {
  return (
    <Card variant="outlined">
      {rows.map((row, index) => (
        <Fragment key={row.view}>
          {index > 0 && <Divider sx={{ mx: 2 }} />}
          <ListItemButton onClick={() => onOpen(row.view)} data-testid={`club-wa-row-${row.view}`} sx={{ minHeight: 60, gap: 1.5 }}>
            <ListItemIcon sx={{ minWidth: 0, color: 'primary.main' }}>{row.icon}</ListItemIcon>
            <ListItemText primary={row.label} secondary={row.caption} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
            <ChevronRightRoundedIcon sx={{ color: 'text.secondary' }} />
          </ListItemButton>
        </Fragment>
      ))}
    </Card>
  );
}
