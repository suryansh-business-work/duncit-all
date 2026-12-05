import type { ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Chip, Stack, Typography } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import { useTranslation } from '@duncit/shell';

/** The error tint a red tab and a red section share, from the theme's own tokens. */
export const errorTint = (theme: Theme) => alpha(theme.palette.error.main, theme.palette.action.selectedOpacity);

interface Props {
  id: string;
  title: string;
  hint?: string;
  icon: ReactNode;
  expanded: boolean;
  onToggle: (open: boolean) => void;
  /** Fields in this section that will not save; above zero the section turns red. */
  errorCount: number;
  children: ReactNode;
}

/**
 * One collapsible group of fields in the category dialog. A section holding an
 * invalid field is drawn in the error colour — border, header tint, icon and a
 * count — so it can be found with the section closed.
 */
export default function FormSection({ id, title, hint, icon, expanded, onToggle, errorCount, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const hasError = errorCount > 0;
  return (
    <Accordion
      expanded={expanded}
      onChange={(_event, open) => onToggle(open)}
      disableGutters
      elevation={0}
      data-testid={`category-section-${id}`}
      data-error={hasError ? 'true' : undefined}
      sx={{
        border: 1,
        borderColor: hasError ? 'error.main' : 'divider',
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: 'background.paper',
        '&::before': { display: 'none' },
      }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        id={`category-section-${id}-header`}
        aria-controls={`category-section-${id}-content`}
        sx={{ px: 2, minHeight: 56, bgcolor: hasError ? errorTint : 'transparent' }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flex: 1, minWidth: 0, pr: 1 }}>
          <Box sx={{ display: 'flex', color: hasError ? 'error.main' : 'primary.main' }}>
            {hasError ? <ErrorOutlineIcon /> : icon}
          </Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              component="h3"
              variant="subtitle2"
              sx={{ fontWeight: 700, color: hasError ? 'error.main' : 'text.primary' }}
            >
              {title}
            </Typography>
            {hint && (
              <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
                {hint}
              </Typography>
            )}
          </Box>
          {hasError && (
            <Chip
              size="small"
              color="error"
              label={t('admin.categories.form.issueCount', { vars: { count: errorCount } })}
              data-testid={`category-section-${id}-issues`}
            />
          )}
        </Stack>
      </AccordionSummary>
      <AccordionDetails
        id={`category-section-${id}-content`}
        sx={{ px: 2, pt: 2, pb: 2.5, borderTop: 1, borderColor: 'divider' }}
      >
        {children}
      </AccordionDetails>
    </Accordion>
  );
}
