import { useId, type ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

interface Props {
  name: string;
  title: string;
  /** What is in it, said on the closed row, so nobody opens it to find out. */
  summary?: string;
  icon: ReactNode;
  defaultExpanded?: boolean;
  children: ReactNode;
}

/** One part of a chat's details: a row that says what is in it, and opens on it. */
export default function DetailsSection({ name, title, summary, icon, defaultExpanded = false, children }: Readonly<Props>) {
  const id = useId();
  return (
    <Accordion
      disableGutters
      defaultExpanded={defaultExpanded}
      slotProps={{ heading: { component: 'h3' }, transition: { unmountOnExit: true } }}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, '&::before': { display: 'none' } }}
      data-testid={`chat-section-${name}`}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />} id={`${id}-summary`} aria-controls={`${id}-content`}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, color: 'text.secondary' }}>
          {icon}
          <Stack sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" component="span" color="text.primary">
              {title}
            </Typography>
            {summary && (
              <Typography variant="caption" component="span" color="text.secondary" noWrap>
                {summary}
              </Typography>
            )}
          </Stack>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
}
