import type { ReactNode } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { SURFACE_SX } from '../../theme';

interface Props {
  testId: string;
  /** What a screen reader says the card opens. */
  label: string;
  onOpen: () => void;
  title: string;
  /** What sits at the title's end: the amount, or the status chip. */
  trailing: ReactNode;
  /** The lines under the title. */
  children: ReactNode;
  /** The last line: the status chip at the start, one short fact at the end. */
  footer?: { chip: ReactNode; meta: ReactNode };
}

const LINE_SX = { justifyContent: 'space-between', alignItems: 'center', gap: `${spacing.sm}px` } as const;

/** One card of a Studio desk list (orders, returns, deletion refunds). Native twin: brand-studio/DeskRow. */
export default function DeskCard({ testId, label, onOpen, title, trailing, children, footer }: Readonly<Props>) {
  return (
    <Box component="li" sx={{ ...SURFACE_SX, overflow: 'hidden' }}>
      <ButtonBase
        onClick={onOpen}
        aria-label={label}
        data-testid={testId}
        sx={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', textAlign: 'left', p: `${spacing.card}px`, gap: `${spacing.xs}px` }}
      >
        <Stack direction="row" sx={LINE_SX}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, minWidth: 0 }}>{title}</Typography>
          {trailing}
        </Stack>
        {children}
        {footer && (
          <Stack direction="row" sx={{ ...LINE_SX, flexWrap: 'wrap' }}>
            {footer.chip}
            {footer.meta}
          </Stack>
        )}
      </ButtonBase>
    </Box>
  );
}
