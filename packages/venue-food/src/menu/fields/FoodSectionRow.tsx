import { useState, type ReactNode } from 'react';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { Accordion, AccordionDetails, AccordionSummary, Stack, Typography } from '@mui/material';

interface Props {
  title: string;
  /** What the section holds now, shown under its title. */
  summary: string;
  /** A field inside was refused: the row stays open so its message is seen. */
  invalid: boolean;
  testId: string;
  children: ReactNode;
}

/** One Food Settings section as a row of the list card, opened on a tap. */
export default function FoodSectionRow({ title, summary, invalid, testId, children }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  return (
    <Accordion
      variant="outlined"
      disableGutters
      expanded={open || invalid}
      onChange={(_, next) => setOpen(next)}
      data-testid={testId}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Stack>
          <Typography variant="subtitle2" component="span" sx={{ fontWeight: 800 }}>
            {title}
          </Typography>
          {summary && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {summary}
            </Typography>
          )}
        </Stack>
      </AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
}
