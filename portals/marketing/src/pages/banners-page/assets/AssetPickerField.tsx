import { useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { FormHelperText, Stack, Tooltip, Typography } from '@mui/material';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { MEDIA_ASSET, type MediaAsset, type MediaAssetKind } from '../../media-library-page/queries';
import AssetById from './AssetById';
import AssetPickerDialog from './AssetPickerDialog';

interface Props {
  label: string;
  hint: string;
  kind: MediaAssetKind;
  /** The chosen image ids, in order. One slot holds at most one. */
  value: readonly string[];
  onChange: (ids: string[]) => void;
  /** How many may be chosen: 1 replaces on every pick, more toggles each pick up to the cap. */
  max: number;
  disabled: boolean;
  error?: string;
  testId: string;
}

/** Choose Media Library images of one kind for a banner: the chosen ones as thumbnails, each removable. */
export default function AssetPickerField({ label, hint, kind, value, onChange, max, disabled, error, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [open, setOpen] = useState(false);
  const full = max > 1 && value.length >= max;

  const pick = (asset: MediaAsset) => {
    // The row the grid already holds answers the thumbnail's own read, so a pick costs no second request.
    client.writeQuery({ query: MEDIA_ASSET, variables: { id: asset.id }, data: { mediaAsset: { __typename: 'MediaAsset', id: asset.id, name: asset.name, kind: asset.kind, thumbnail_url: asset.thumbnail_url } } });
    if (max === 1) {
      onChange([asset.id]);
      setOpen(false);
      return;
    }
    if (value.includes(asset.id)) onChange(value.filter((id) => id !== asset.id));
    else if (!full) onChange([...value, asset.id]);
  };

  return (
    <Stack spacing={1} data-testid={testId}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" component="h3">
          {label}
        </Typography>
        <DuncitButton size="small" variant="outlined" startIcon={<AddPhotoAlternateIcon />} disabled={disabled} onClick={() => setOpen(true)} data-testid={`${testId}-choose`}>
          {value.length > 0 && max === 1 ? t('marketing.banners.change') : t('marketing.banners.choose')}
        </DuncitButton>
      </Stack>
      {value.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          {t('marketing.banners.noneChosen')}
        </Typography>
      )}
      {value.map((id) => (
        <Stack key={id} direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <AssetById id={id} />
          <Tooltip title={t('marketing.banners.remove')}>
            <DuncitIconButton size="small" aria-label={t('marketing.banners.removeImage', { vars: { label } })} disabled={disabled} onClick={() => onChange(value.filter((other) => other !== id))} data-testid={`${testId}-remove-${id}`}>
              <CloseIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        </Stack>
      ))}
      <FormHelperText error={!!error}>{error ?? (full ? t('marketing.banners.logosFull', { vars: { max: String(max) } }) : hint)}</FormHelperText>
      <AssetPickerDialog open={open} kind={kind} title={label} selected={value} onPick={pick} onClose={() => setOpen(false)} />
    </Stack>
  );
}
