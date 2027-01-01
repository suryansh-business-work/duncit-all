import { ReactNode } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Stack,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

interface Props {
  id: string;
  title: string;
  icon?: ReactNode;
  defaultExpanded?: boolean;
  expanded: boolean;
  onChange: (open: boolean) => void;
  /** Colors the summary header/title in the theme error color (e.g. invalid section). */
  error?: boolean;
  /** A bare row on the page ground: no card and no icon (the pod page). */
  plain?: boolean;
  /** One line under the title saying what is folded inside. */
  hint?: string;
  children: ReactNode;
}

const PLAIN_SX = { '&:before': { display: 'none' }, bgcolor: 'transparent' } as const;
const CARD_SX = {
  '&:before': { display: 'none' },
  mb: 1.5,
  border: '1px solid',
  borderRadius: '24px',
  overflow: 'hidden',
  boxShadow: 'var(--duncit-card-shadow)',
  bgcolor: 'background.paper',
  '&.Mui-expanded': { mb: 1.5 },
} as const;

/** One collapsible section: a 24px surface card whose header is an icon disc and
 * a section title, or a plain row. Native twin: components/details/Accordion. */
export default function PodAccordion({
  id,
  title,
  icon,
  expanded,
  onChange,
  error = false,
  plain = false,
  hint,
  children,
}: Readonly<Props>) {
  const tint = error ? 'error.main' : 'secondary.main';
  return (
    <Accordion
      data-testid={id}
      expanded={expanded}
      onChange={(_, v) => onChange(v)}
      disableGutters
      square
      elevation={0}
      sx={plain ? PLAIN_SX : { ...CARD_SX, borderColor: error ? 'error.main' : 'var(--duncit-card-border)' }}
    >
      <AccordionSummary
        data-testid={`${id}-header`}
        expandIcon={<ExpandMoreIcon sx={{ color: 'text.secondary' }} />}
        sx={{ minHeight: plain ? 56 : 64, px: plain ? 0 : 2 }}
        aria-controls={`${id}-content`}
        id={`${id}-header`}
      >
        <Stack
          direction="row"
          spacing={1.5}
          sx={{
            alignItems: "center",
            flex: 1,
            minWidth: 0
          }}>
          {icon && !plain && (
            <Box
              sx={{
                width: 36,
                height: 36,
                flexShrink: 0,
                borderRadius: '50%',
                bgcolor: 'action.hover',
                color: tint,
                display: 'grid',
                placeItems: 'center',
                '& svg': { fontSize: 20 },
              }}
            >
              {icon}
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="subtitle1"
              color={error ? 'error.main' : undefined}
              sx={plain ? { fontSize: 16, fontWeight: 500 } : { fontSize: '1.05rem', fontWeight: 600 }}
            >
              {title}
            </Typography>
            {hint && (
              <Typography variant="body2" color="text.secondary" noWrap>
                {hint}
              </Typography>
            )}
          </Box>
        </Stack>
      </AccordionSummary>
      <AccordionDetails data-testid={`${id}-content`} sx={{ px: plain ? 0 : 2, pt: 0, pb: 2 }}>{children}</AccordionDetails>
    </Accordion>
  );
}
