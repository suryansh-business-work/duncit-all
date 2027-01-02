import { useState, type ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

interface Props {
  testId: string;
  icon: ReactNode;
  title: string;
  hint: string;
  /** Holds the row open: an error inside it must never be out of sight. */
  forceOpen: boolean;
  children: ReactNode;
}

/** An optional field folded into one row, the member apps' phone layout. */
export default function OptionalFold({ testId, icon, title, hint, forceOpen, children }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  return (
    <Accordion
      disableGutters
      elevation={0}
      square
      expanded={open || forceOpen}
      onChange={(_, next) => setOpen(next)}
      data-testid={testId}
      sx={{ bgcolor: 'transparent', borderTop: 1, borderColor: 'divider' }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon color="primary" />} sx={{ px: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'primary.main' }}>
          {icon}
          <Box>
            <Typography sx={{ fontWeight: 700, color: 'text.primary' }}>{title}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {hint}
            </Typography>
          </Box>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0 }}>{children}</AccordionDetails>
    </Accordion>
  );
}
