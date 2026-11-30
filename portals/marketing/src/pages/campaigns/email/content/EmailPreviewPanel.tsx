import { useState } from 'react';
import { Alert, Box, LinearProgress, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import DesktopWindowsIcon from '@mui/icons-material/DesktopWindows';
import SmartphoneIcon from '@mui/icons-material/Smartphone';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import CampaignHtmlFrame from '../../shared/CampaignHtmlFrame';
import { written } from '../email-copy';
import type { EmailCampaignPreview } from '../queries';
import type { EmailPreview } from './useEmailPreview';

type Screen = 'desktop' | 'mobile';

/** A phone's width, in CSS pixels. */
const MOBILE_WIDTH = 390;

/** What the server makes of the email besides its picture: mistakes, unknown variables, its size. */
function Findings({ preview }: Readonly<{ preview: EmailCampaignPreview }>) {
  const { t } = useTranslation();
  const { errors, unknown_variables: unknown, size_kb } = preview;
  return (
    <>
      {errors.map((error) => (
        <Alert key={error} severity="error">
          {error}
        </Alert>
      ))}
      {unknown.length > 0 && (
        <Alert severity="warning" data-testid="unknown-variables">
          {t('marketing.campaigns.email.unknownVariables', { count: unknown.length, vars: { names: unknown.map(written).join(', ') } })}
        </Alert>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.campaigns.email.size', { vars: { size: size_kb } })}
      </Typography>
    </>
  );
}

/** The email as somebody reads it, on a computer or on a phone, beside the editor. */
export default function EmailPreviewPanel({ input, preview, loading, error }: Readonly<EmailPreview>) {
  const { t } = useTranslation();
  const [screen, setScreen] = useState<Screen>('desktop');
  const waiting = loading && Boolean(input.body.trim());

  return (
    <SectionCard
      title={t('marketing.campaigns.email.preview')}
      action={
        <ToggleButtonGroup
          exclusive
          size="small"
          value={screen}
          onChange={(_event, next: Screen | null) => setScreen(next ?? screen)}
          aria-label={t('marketing.campaigns.email.previewOn')}
        >
          <ToggleButton value="desktop" aria-label={t('marketing.campaigns.email.desktop')}>
            <DesktopWindowsIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="mobile" aria-label={t('marketing.campaigns.email.mobile')}>
            <SmartphoneIcon fontSize="small" />
          </ToggleButton>
        </ToggleButtonGroup>
      }
    >
      <Stack spacing={1.5}>
        <Box data-testid="preview-inbox-line">
          <Typography variant="body2" sx={{ fontWeight: 'fontWeightBold', wordBreak: 'break-word' }}>
            {preview?.subject || input.subject || t('marketing.campaigns.email.noSubject')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {input.preheader || t('marketing.campaigns.email.noPreheader')}
          </Typography>
        </Box>
        <Box sx={{ height: 4 }}>{waiting && <LinearProgress aria-label={t('marketing.campaigns.email.rendering')} />}</Box>
        {error && <Alert severity="error">{parseApiError(error, t('marketing.campaigns.email.previewFailed'))}</Alert>}
        {preview && <Findings preview={preview} />}
        <CampaignHtmlFrame
          html={preview?.html ?? ''}
          title={t('marketing.campaigns.email.preview')}
          placeholder={t('marketing.campaigns.email.previewEmpty')}
          width={screen === 'mobile' ? MOBILE_WIDTH : undefined}
        />
      </Stack>
    </SectionCard>
  );
}
