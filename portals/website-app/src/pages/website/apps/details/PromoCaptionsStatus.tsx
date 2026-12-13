import { Link as RouterLink } from 'react-router';
import { Alert, Paper, Stack, Typography } from '@mui/material';
import SubtitlesIcon from '@mui/icons-material/SubtitlesOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { TAB_PARAM } from '@duncit/tabs';
import CaptionStatusChip from '../captions/CaptionStatusChip';
import { useCaptionTracks, useLanguageLabel } from '../captions/useCaptionTracks';

interface Props {
  appId: string;
  /** Whether the saved page has a promo video (subtitles are made for a saved one). */
  hasPromo: boolean;
}

/** Where the promo video's English and Hindi subtitles stand, and the way to the editor. */
export default function PromoCaptionsStatus({ appId, hasPromo }: Readonly<Props>) {
  const { t } = useTranslation();
  const languageLabel = useLanguageLabel();
  const { tracks, error } = useCaptionTracks(hasPromo ? { kind: 'APP_PROMO', id: appId } : null);

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={1.5}>
        <Typography variant="subtitle2" component="h3">
          {t('websiteApp.apps.page.captions')}
        </Typography>
        {!hasPromo && <Typography variant="body2">{t('websiteApp.apps.page.captionsNone')}</Typography>}
        {hasPromo && error && <Alert severity="error">{t('websiteApp.apps.captions.loadFailed')}</Alert>}
        {hasPromo && !error && (
          <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
            {tracks.map(({ language, track }) => (
              <CaptionStatusChip key={language} track={track} prefix={languageLabel(language)} />
            ))}
            <DuncitButton component={RouterLink} to={`?${TAB_PARAM}=captions&video=promo`} size="small" startIcon={<SubtitlesIcon />}>
              {t('websiteApp.apps.page.editCaptions')}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
