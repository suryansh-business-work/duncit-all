import type { ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

interface Props {
  testId: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  children: ReactNode;
}

/** One thing a buyer is told before paying: a line, a line under it, and the rest on tap. */
export default function ProductFactRow({ testId, icon, title, subtitle, children }: Readonly<Props>) {
  return (
    <Accordion
      data-testid={testId}
      disableGutters
      elevation={0}
      square
      sx={{ bgcolor: 'transparent', borderBottom: 1, borderColor: 'divider', '&::before': { display: 'none' } }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon sx={{ color: 'text.primary' }} />}
        sx={{ minHeight: 62, px: 0, '& .MuiAccordionSummary-content': { alignItems: 'center', gap: 2, my: 0 } }}
      >
        <Box sx={{ display: 'flex', color: 'primary.main' }}>{icon}</Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 15, fontWeight: 700 }}>{title}</Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{subtitle}</Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>{children}</AccordionDetails>
    </Accordion>
  );
}
