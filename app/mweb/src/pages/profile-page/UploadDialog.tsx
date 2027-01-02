import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import {
  Box,
  CircularProgress,
  Dialog,
  DialogContent,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import CloseIcon from '@mui/icons-material/Close';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import MediaPickerDialog from '../../components/MediaPickerDialog';
import { CREATE_POST } from './queries';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export default function UploadDialog({ open, onClose, onSuccess, onError }: Readonly<Props>) {
  const { t } = useTranslation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [createPost] = useMutation<any>(CREATE_POST);

  const reset = () => {
    setImageUrl(null);
    setCaption('');
    setBusy(false);
  };
  const close = () => {
    if (busy) return;
    reset();
    onClose();
  };

  const submit = async () => {
    setBusy(true);
    try {
      await createPost({ variables: { input: { image_url: imageUrl, caption } } });
      reset();
      onSuccess('Post shared.');
    } catch (e: any) {
      onError(e?.message ?? 'Could not share post');
      setBusy(false);
    }
  };

  return (
    <Dialog
      data-testid="upload-dialog"
      open={open}
      onClose={close}
      fullWidth
      maxWidth="sm"
      aria-labelledby="upload-dialog-title"
    >
      <Stack
        direction="row"
        sx={{
          alignItems: "center",
          px: 2,
          py: 1
        }}>
        <Typography
          id="upload-dialog-title"
          data-testid="upload-dialog-title"
          variant="subtitle1"
          component="h2"
          sx={{
            fontWeight: 600,
            flex: 1
          }}>
          New post
        </Typography>
        <DuncitIconButton
          data-testid="upload-dialog-close"
          onClick={close}
          disabled={busy}
          aria-label={t('mweb.common.close')}
        >
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <Divider />
      <DialogContent>
        {imageUrl ? (
          <Stack spacing={2}>
            <Box
              data-testid="upload-dialog-preview"
              component="img"
              src={imageUrl}
              alt="preview"
              sx={{
                width: '100%',
                maxHeight: 420,
                objectFit: 'contain',
                bgcolor: 'common.black',
                borderRadius: `${radii.xs}px`,
              }}
            />
            <TextField
              data-testid="upload-dialog-caption"
              label={t('mweb.profile.writeACaption')}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              multiline
              minRows={2}
              maxRows={6}
              helperText={`${caption.length}/2200`}
              slotProps={{
                htmlInput: { maxLength: 2200, 'data-testid': 'upload-dialog-caption-input' }
              }}
            />
            <Stack direction="row" spacing={1} sx={{
              justifyContent: "flex-end"
            }}>
              <DuncitButton data-testid="upload-dialog-change-photo" onClick={() => setPickerOpen(true)} disabled={busy}>
                Change photo
              </DuncitButton>
              <DuncitButton data-testid="upload-dialog-share" variant="contained" onClick={submit} disabled={busy}>
                {busy ? <CircularProgress size={20} aria-label={t('mweb.a11y.loading')} /> : 'Share'}
              </DuncitButton>
            </Stack>
          </Stack>
        ) : (
          <Stack
            data-testid="upload-dialog-empty"
            spacing={2}
            sx={{
              alignItems: "center",
              py: 4
            }}>
            <AddPhotoAlternateIcon sx={{ fontSize: 72, color: 'text.secondary' }} />
            <Typography variant="body1">{t('mweb.profile.pickAnImageToShare')}</Typography>
            <DuncitButton data-testid="upload-dialog-choose-image" variant="contained" onClick={() => setPickerOpen(true)}>
              Choose image
            </DuncitButton>
          </Stack>
        )}
      </DialogContent>
      <MediaPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPicked={(url) => setImageUrl(url)}
        folder="/posts"
        surface="MWEB"
        title={t('mweb.profile.chooseImageForYourPost')}
      />
    </Dialog>
  );
}
