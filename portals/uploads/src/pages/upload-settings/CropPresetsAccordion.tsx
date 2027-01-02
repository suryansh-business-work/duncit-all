import { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  FormHelperText,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DuncitButton } from '@duncit/buttons';
import { PRESET_USAGE_NOTE_KEYS, type UploadCropPreset, type UploadSettings } from './queries';
import { useTranslation } from '@duncit/shell';

interface Props {
  settings: UploadSettings;
  saving: boolean;
  onSave: (input: Record<string, unknown>) => void;
}

type Draft = UploadCropPreset;

const toDraft = (presets: UploadCropPreset[]): Draft[] =>
  presets.map(({ key, label, width, height, enabled }) => ({ key, label, width, height, enabled }));

/** Accordion 2 — image crop resolution presets (No Crop default, 16:9,
 * Vertical, Pod Feature, Pod Moment, …) with the researched usage notes. */
export default function CropPresetsAccordion({ settings, saving, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const [presets, setPresets] = useState<Draft[]>(toDraft(settings.crop_presets));
  const [defaultKey, setDefaultKey] = useState(settings.default_crop_key);

  useEffect(() => {
    setPresets(toDraft(settings.crop_presets));
    setDefaultKey(settings.default_crop_key);
  }, [settings]);

  const patch = (key: string, changes: Partial<Draft>) => {
    setPresets((prev) => prev.map((p) => (p.key === key ? { ...p, ...changes } : p)));
  };

  const enabledPresets = presets.filter((p) => p.enabled);
  const defaultValid = enabledPresets.some((p) => p.key === defaultKey);
  // An enabled preset (other than No Crop) must have a real target resolution;
  // 0×0 would produce an invalid crop in the client crop step.
  const needsDims = (p: Draft) => p.enabled && p.key !== 'NO_CROP';
  const invalidDims = presets.some((p) => needsDims(p) && (p.width <= 0 || p.height <= 0));

  return (
    <Accordion>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography sx={{
          fontWeight: 700
        }}>{t('admin.uploads.cropTitle')}</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2}>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            {t('uploads.settings.cropIntro')}
          </Typography>
          <FormHelperText>{t('uploads.settings.cropRowHint')}</FormHelperText>
          {presets.map((preset) => (
            <Stack
              key={preset.key}
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              sx={{
                alignItems: { md: 'center' },
                p: 1.5,
                borderRadius: 1.5,
                bgcolor: 'action.hover'
              }}>
              <Switch
                checked={preset.enabled}
                onChange={(e) => patch(preset.key, { enabled: e.target.checked })}
                slotProps={{
                  input: { 'aria-label': t('uploads.settings.presetEnabled', { vars: { preset: preset.label } }) }
                }}
              />
              <Stack sx={{ flex: 1, minWidth: 180 }}>
                <Typography variant="body2" sx={{
                  fontWeight: 700
                }}>
                  {preset.label}
                </Typography>
                <Typography variant="caption" sx={{
                  color: "text.secondary"
                }}>
                  {t(PRESET_USAGE_NOTE_KEYS[preset.key] ?? 'uploads.settings.presetNotes.custom')}
                </Typography>
              </Stack>
              <TextField
                label={t('admin.categories.iconWidth')}
                size="small"
                sx={{ width: 110 }}
                value={String(preset.width)}
                disabled={preset.key === 'NO_CROP'}
                error={needsDims(preset) && preset.width <= 0}
                onChange={(e) => patch(preset.key, { width: Number(e.target.value) || 0 })}
              />
              <TextField
                label={t('admin.categories.iconHeight')}
                size="small"
                sx={{ width: 110 }}
                value={String(preset.height)}
                disabled={preset.key === 'NO_CROP'}
                error={needsDims(preset) && preset.height <= 0}
                onChange={(e) => patch(preset.key, { height: Number(e.target.value) || 0 })}
              />
            </Stack>
          ))}
          <TextField
            select
            size="small"
            label={t('admin.uploads.defaultCrop')}
            value={defaultValid ? defaultKey : ''}
            onChange={(e) => setDefaultKey(e.target.value)}
            helperText={t('admin.uploads.defaultCropHint')}
            sx={{ maxWidth: 320 }}
          >
            {enabledPresets.map((p) => (
              <MenuItem key={p.key} value={p.key}>
                {p.label}
              </MenuItem>
            ))}
          </TextField>
          {invalidDims && (
            <Typography variant="caption" color="error">
              {t('uploads.settings.presetDimsInvalid')}
            </Typography>
          )}
          <DuncitButton
            variant="contained"
            sx={{ alignSelf: 'flex-start' }}
            disabled={saving || !defaultValid || invalidDims}
            onClick={() => onSave({ crop_presets: presets, default_crop_key: defaultKey })}
          >
            {t('uploads.settings.saveCrop')}
          </DuncitButton>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
