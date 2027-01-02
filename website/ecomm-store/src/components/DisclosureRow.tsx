import type { ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Typography } from '@mui/material';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';

import { STORE_TOKENS as T } from '../theme/tokens';

interface DisclosureRowProps {
  title: string;
  children: ReactNode;
  /** Starts open; it can still be closed. */
  open?: boolean;
  'data-testid'?: string;
}

/** One flat row under a hairline that opens to show more: a question, a product's small print. */
export function DisclosureRow({ title, children, open = false, 'data-testid': testId }: Readonly<DisclosureRowProps>) {
  return (
    <Accordion defaultExpanded={open} disableGutters square sx={{ bgcolor: 'transparent', color: T.ink, borderTop: 1, borderColor: T.border, '&::before': { display: 'none' } }} data-testid={testId}>
      <AccordionSummary expandIcon={<KeyboardArrowDownRoundedIcon sx={{ color: T.ink }} />} sx={{ minHeight: 64, px: 0 }}>
        <Typography component="h3" sx={{ fontWeight: 500, fontSize: '1.0625rem' }}>
          {title}
        </Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0, pb: '20px', color: T.muted }}>{children}</AccordionDetails>
    </Accordion>
  );
}
