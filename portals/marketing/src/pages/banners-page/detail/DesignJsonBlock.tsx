import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTranslation } from '@duncit/app-settings';

/** The layout as the server keeps it, indented for reading; text that is not JSON is shown as it is. */
export function prettyDesign(json: string): string {
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return json;
  }
}

/** A custom banner is drawn from a layout an AI chat wrote; it can be read here and redrawn only through the chat. */
export default function DesignJsonBlock({ json }: Readonly<{ json: string }>) {
  const { t } = useTranslation();
  return (
    <Box data-testid="banner-design">
      <Alert severity="info" sx={{ mb: 1 }}>
        {t('marketing.banners.customNote')}
      </Alert>
      <Accordion variant="outlined" disableGutters>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls="banner-design-json" id="banner-design-summary">
          <Typography variant="subtitle2">{t('marketing.banners.designJson')}</Typography>
        </AccordionSummary>
        <AccordionDetails id="banner-design-json">
          {/* Wrapped rather than scrolled, so every line is readable without a keyboard-scrollable box. */}
          <Box
            component="pre"
            data-testid="banner-design-json"
            sx={{ typography: 'caption', fontFamily: 'monospace', m: 0, p: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', bgcolor: 'action.hover', borderRadius: 1 }}
          >
            {prettyDesign(json)}
          </Box>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
}
