import { useState } from 'react';
import { Box, FormHelperText, Stack, Typography } from '@mui/material';
import ImageIcon from '@mui/icons-material/ImageOutlined';
import { DuncitButton } from '@duncit/buttons';
import { MediaPickerDialog } from '@duncit/media-picker';
import { useTranslation } from '@duncit/shell';

const FOLDER = '/website/banners';
const F = 'websiteApp.banners.form';

interface Props {
  label: string;
  value: string;
  error?: string;
  onChange: (url: string) => void;
}

/** A page banner's picture: a preview, and the shared media library to pick or upload one. */
export default function ImageField({ label, value, error, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Typography variant="subtitle2" component="span">
        {label}
      </Typography>
      {value && <Box component="img" src={value} alt="" sx={{ width: '100%', maxWidth: 360, borderRadius: 1, bgcolor: 'action.hover', objectFit: 'cover' }} />}
      <Stack direction="row" spacing={1}>
        <DuncitButton variant="outlined" size="small" startIcon={<ImageIcon />} onClick={() => setOpen(true)} aria-label={`${value ? t(`${F}.replaceImage`) : t(`${F}.chooseImage`)}: ${label}`}>
          {value ? t(`${F}.replaceImage`) : t(`${F}.chooseImage`)}
        </DuncitButton>
        {value && (
          <DuncitButton variant="text" size="small" color="error" onClick={() => onChange('')} aria-label={`${t(`${F}.removeImage`)}: ${label}`}>
            {t(`${F}.removeImage`)}
          </DuncitButton>
        )}
      </Stack>
      {error && (
        <FormHelperText error role="alert">
          {error}
        </FormHelperText>
      )}
      <MediaPickerDialog
        open={open}
        onClose={() => setOpen(false)}
        onPicked={(url) => {
          onChange(url);
          setOpen(false);
        }}
        accept="image/*"
        folder={FOLDER}
        title={label}
      />
    </Stack>
  );
}
