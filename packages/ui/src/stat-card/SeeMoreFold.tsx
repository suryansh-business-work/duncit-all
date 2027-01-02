import { useId, useState, type ReactNode } from 'react';
import { Collapse, Stack } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { DuncitButton } from '@duncit/buttons';

export interface SeeMoreFoldProps {
  /** What always shows: a dashboard's four key tiles. */
  children: ReactNode;
  /** What opens under the toggle. Stays mounted while folded, so it keeps its state. */
  more: ReactNode;
  /** The toggle's words while folded, e.g. `t('studioMenu.seeMore')`. */
  moreLabel: string;
  /** The toggle's words while open, e.g. `t('studioMenu.seeLess')`. */
  lessLabel: string;
  /** The toggle's `data-testid`. */
  testId: string;
  /** MUI spacing between the key part, the fold and the toggle. Defaults to 1.5. */
  spacing?: number;
  /** The toggle sits in the middle, its chevron ahead of the words. */
  centered?: boolean;
}

/**
 * A dashboard's key figures, with the rest folded under "See more".
 *
 * The toggle names what it opens (`aria-controls`) and whether it is open
 * (`aria-expanded`), so a screen reader hears the same thing a sighted
 * partner sees. The words come from the caller, which reads them from its
 * own bundle.
 */
export function SeeMoreFold({
  children,
  more,
  moreLabel,
  lessLabel,
  testId,
  spacing = 1.5,
  centered = false,
}: Readonly<SeeMoreFoldProps>) {
  const [open, setOpen] = useState(false);
  const foldId = useId();
  const chevron = open ? <ExpandLessIcon /> : <ExpandMoreIcon />;
  return (
    <Stack spacing={spacing}>
      {children}
      <Collapse in={open} id={foldId}>
        {more}
      </Collapse>
      <DuncitButton
        size="small"
        variant="text"
        aria-expanded={open}
        aria-controls={foldId}
        startIcon={centered ? chevron : undefined}
        endIcon={centered ? undefined : chevron}
        onClick={() => setOpen((shown) => !shown)}
        data-testid={testId}
        sx={{ alignSelf: centered ? 'center' : 'flex-start' }}
      >
        {open ? lessLabel : moreLabel}
      </DuncitButton>
    </Stack>
  );
}
