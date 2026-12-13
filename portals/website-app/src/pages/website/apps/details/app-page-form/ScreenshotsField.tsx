import { useState } from 'react';
import { Box, FormHelperText, Stack, Typography } from '@mui/material';
import AddPhotoIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { APP_PAGE_SCREENSHOTS_MAX } from '@duncit/forms/schemas';
import { MediaPickerDialog } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';
import { listMessage, type ListError } from './app-page.types';

const FOLDER = '/website/apps/screenshots';

interface Props {
  value: string[];
  error: ListError;
  onChange: (next: string[]) => void;
}

/** The app's pictures, in the order the page shows them: picked one at a time, removed in place. */
export default function ScreenshotsField({ value, error, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const message = listMessage(error);

  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2" component="h3">
        {t('websiteApp.apps.page.screenshots')}
      </Typography>
      <Stack direction="row" useFlexGap spacing={1.5} sx={{ flexWrap: 'wrap' }}>
        {value.map((url, index) => {
          const n = index + 1;
          return (
            <Box key={url} sx={{ position: 'relative', width: 96 }}>
              <Box
                component="img"
                src={url}
                alt={t('websiteApp.apps.page.screenshot', { vars: { n } })}
                sx={{ width: 96, aspectRatio: '9 / 16', borderRadius: 1, bgcolor: 'action.hover', objectFit: 'cover', display: 'block' }}
              />
              <DuncitIconButton
                size="small"
                aria-label={t('websiteApp.apps.page.removeScreenshot', { vars: { n } })}
                onClick={() => onChange(value.filter((_, at) => at !== index))}
                sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'background.paper' }}
              >
                <DeleteIcon fontSize="small" />
              </DuncitIconButton>
            </Box>
          );
        })}
      </Stack>
      <div>
        <DuncitButton variant="outlined" size="small" startIcon={<AddPhotoIcon />} disabled={value.length >= APP_PAGE_SCREENSHOTS_MAX} onClick={() => setOpen(true)}>
          {t('websiteApp.apps.page.addScreenshot')}
        </DuncitButton>
      </div>
      <FormHelperText error={!!message} role={message ? 'alert' : undefined}>
        {message ?? t('websiteApp.apps.page.screenshotsHint', { vars: { max: APP_PAGE_SCREENSHOTS_MAX } })}
      </FormHelperText>
      <MediaPickerDialog
        open={open}
        onClose={() => setOpen(false)}
        onPicked={(url) => {
          onChange(value.includes(url) ? value : [...value, url]);
          setOpen(false);
        }}
        accept="image/*"
        orientation="portrait"
        folder={FOLDER}
        title={t('websiteApp.apps.page.screenshots')}
      />
    </Stack>
  );
}
