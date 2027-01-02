import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  FormControlLabel,
  FormHelperText,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { UploadSettings } from './queries';
import { useTranslation } from '@duncit/shell';

interface Props {
  settings: UploadSettings;
  saving: boolean;
  onSave: (input: Record<string, unknown>) => void;
}

/**
 * Accordion 5 — whether uploads from THIS surface are screened by AI.
 *
 * Only the switch lives here. Everything else about AI Monitoring — the wording
 * shown to the person uploading, the prompt the model runs, and the full
 * check history — is owned by AI Portal > AI Monitoring, so there is one place
 * to configure it and one place to read it rather than a copy per portal.
 */
export default function AiMonitoringAccordion({ settings, saving, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Accordion data-testid="upload-settings-ai">
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography sx={{
          fontWeight: 700
        }}>{t('admin.uploads.aiTitle')}</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2}>
          <FormControlLabel
            control={
              <Switch
                checked={settings.ai_image_monitoring_enabled}
                disabled={saving}
                onChange={(e) => onSave({ ai_image_monitoring_enabled: e.target.checked })}
                slotProps={{ input: { 'data-testid': 'upload-settings-ai-switch', 'aria-describedby': 'upload-ai-review-hint' } as Record<string, string> }}
              />
            }
            label={t('admin.uploads.aiReview')}
          />
          <FormHelperText id="upload-ai-review-hint">{t('uploads.settings.aiReviewHint')}</FormHelperText>
          <Alert severity="info">
            {t('uploads.settings.aiHistoryNote')}
          </Alert>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
