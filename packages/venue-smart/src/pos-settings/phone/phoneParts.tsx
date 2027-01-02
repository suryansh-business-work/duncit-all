import type { ReactNode } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { layout, radii, spacing } from '@duncit/auth-tokens';
import type { DuncitColumn } from '@duncit/table';
import { onPhone, softGround } from '../../common/phone';

/** What a column looks like on a phone: which one, how wide, how its cell is drawn and, when that says other words, what it sorts on. */
export type PhoneColumn<T> = Pick<DuncitColumn<T>, 'width' | 'cellRenderer' | 'sortValue'> & { field: string };

/** The phone's columns first, in the order given; every other column follows, so its sort and filter stay. */
export function phoneColumns<T>(columns: DuncitColumn<T>[], lead: PhoneColumn<T>[]): DuncitColumn<T>[] {
  const fields = new Set(lead.map((each) => each.field));
  const first = lead.flatMap((over) => columns.filter((column) => column.field === over.field).map((column) => ({ ...column, ...over })));
  return [...first, ...columns.filter((column) => !fields.has(column.field))];
}

/** The round soft disc a row opens with. */
export function Disc({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box
      aria-hidden
      sx={{
        width: layout.touchTargetIos,
        height: layout.touchTargetIos,
        flexShrink: 0,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        color: 'primary.main',
        fontWeight: 700,
        bgcolor: softGround,
      }}
    >
      {children}
    </Box>
  );
}

/** A row's disc (or dot), its name and the quieter line under it. */
export function RowText({ lead, title, sub }: Readonly<{ lead?: ReactNode; title: string; sub: string }>) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, whiteSpace: 'normal' }}>
      {lead}
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle2" component="p" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {sub ? (
          <Typography variant="caption" component="p" color="text.secondary">
            {sub}
          </Typography>
        ) : null}
      </Box>
    </Stack>
  );
}

/** The app's quiet pill at the end of a row. */
export function SoftChip({ label }: Readonly<{ label: string }>) {
  return <Chip size="small" label={label} sx={{ bgcolor: softGround, color: 'primary.main', fontWeight: 700 }} />;
}

export const dotSx = { width: spacing.sm, height: spacing.sm, flexShrink: 0, borderRadius: '50%', bgcolor: 'primary.main' } as const;

/** The table as one white rounded card on a phone; a desktop screen is untouched. */
export function PhoneCard({ children }: Readonly<{ children: ReactNode }>) {
  return <Box sx={onPhone({ '& .MuiPaper-outlined': { borderColor: 'transparent', borderRadius: `${radii.xl}px` } })}>{children}</Box>;
}
