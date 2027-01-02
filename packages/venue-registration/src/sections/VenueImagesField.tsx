import { useState } from 'react';
import { Box, FormHelperText, Stack, Typography } from '@mui/material';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import DeleteIcon from '@mui/icons-material/Delete';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import MediaPickerDialog from '@duncit/media-picker';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  coverImageUrl: string;
  /** Validation message for the (mandatory) cover image. */
  coverError?: string;
  gallery: string[];
  disabled?: boolean;
  onCoverChange: (url: string) => void;
  onGalleryChange: (urls: string[]) => void;
}

/** Cover + gallery pickers with their upload dialogs, self-contained. */
export default function VenueImagesField({
  coverImageUrl,
  coverError,
  gallery,
  disabled,
  onCoverChange,
  onGalleryChange,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [galleryPickerOpen, setGalleryPickerOpen] = useState(false);

  return (
    <Stack spacing={2}>
      <Stack spacing={1}>
        <Typography variant="body2" color={coverError ? 'error.main' : 'text.secondary'}>
          {t('partners.registerVenuePage.coverImage')} *
        </Typography>
        {coverImageUrl && (
          <Box
            sx={{
              width: '100%',
              aspectRatio: '16 / 9',
              borderRadius: `${radii.xs}px`,
              overflow: 'hidden',
              bgcolor: 'action.hover',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Box
              component="img"
              src={coverImageUrl}
              alt={t('partners.registerVenuePage.venueCover')}
              sx={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', display: 'block' }}
            />
          </Box>
        )}
        <DuncitButton
          startIcon={<UploadFileIcon />}
          variant="outlined"
          disabled={disabled}
          onClick={() => setCoverPickerOpen(true)}
        >
          {coverImageUrl ? t('partners.registerVenuePage.changeCoverImage') : t('partners.registerVenuePage.uploadCoverImage')}
        </DuncitButton>
        {coverError && <FormHelperText error data-testid="register-venue-cover-error">{coverError}</FormHelperText>}
      </Stack>
      <Stack spacing={1}>
        <Stack
          direction="row"
          spacing={1}
          sx={{
            alignItems: "center",
            justifyContent: "space-between"
          }}>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            {t('partners.registerVenuePage.otherImages')}
          </Typography>
          <DuncitButton
            size="small"
            startIcon={<AddPhotoAlternateIcon />}
            disabled={disabled}
            onClick={() => setGalleryPickerOpen(true)}
          >
            {t('partners.registerVenuePage.addImage')}
          </DuncitButton>
        </Stack>
        {gallery.length ? (
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))' }}>
            {gallery.map((url, index) => (
              <Box key={url} sx={{ position: 'relative', aspectRatio: '1 / 1' }}>
                <Box
                  component="img"
                  src={url}
                  alt={t('partners.registerVenuePage.venueGallery')}
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: `${radii.xs}px` }}
                />
                <DuncitIconButton
                  size="small"
                  disabled={disabled}
                  aria-label={t('partners.registerVenuePage.removeImage')}
                  onClick={() => onGalleryChange(gallery.filter((_url, itemIndex) => itemIndex !== index))}
                  sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'background.paper' }}
                >
                  <DeleteIcon fontSize="small" />
                </DuncitIconButton>
              </Box>
            ))}
          </Box>
        ) : (
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            {t('partners.registerVenuePage.hints.gallery')}
          </Typography>
        )}
      </Stack>
      <MediaPickerDialog
        open={coverPickerOpen}
        onClose={() => setCoverPickerOpen(false)}
        onPicked={(url) => {
          onCoverChange(url);
          setCoverPickerOpen(false);
        }}
        folder="/venues/cover"
        title={t('partners.registerVenuePage.uploadCoverImage')}
      />
      <MediaPickerDialog
        open={galleryPickerOpen}
        onClose={() => setGalleryPickerOpen(false)}
        onPicked={(url) => {
          onGalleryChange(Array.from(new Set([...gallery, url])));
          setGalleryPickerOpen(false);
        }}
        folder="/venues/gallery"
        title={t('partners.registerVenuePage.addVenueImage')}
      />
    </Stack>
  );
}
