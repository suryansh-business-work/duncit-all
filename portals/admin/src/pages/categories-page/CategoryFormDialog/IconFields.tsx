import { Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import IconPickerField from '../../../components/IconPickerField';
import MediaPickerField from '../../../components/MediaPickerField';
import DarkIconField from './DarkIconField';
import IconContrastPanel from '../icon-contrast/IconContrastPanel';
import type { FieldsProps } from './GeneralFields';

/** The icon as a Material icon or a light mode image, plus the dark mode image. */
export default function IconFields({ form, patch }: Readonly<FieldsProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <ToggleButtonGroup
        value={form.iconMode}
        exclusive
        fullWidth
        size="small"
        onChange={(_event, nextMode) => {
          if (!nextMode) return;
          patch({ iconMode: nextMode, icon: '' });
        }}
      >
        <ToggleButton value="ICON">{t('admin.categories.muiIcon')}</ToggleButton>
        <ToggleButton value="IMAGE">{t('admin.branding.assetImage')}</ToggleButton>
      </ToggleButtonGroup>
      {form.iconMode === 'ICON' ? (
        <IconPickerField
          value={form.icon}
          onChange={(next) => patch({ icon: next })}
          helperText={t('admin.categories.muiIconHint')}
        />
      ) : (
        <MediaPickerField
          label={t('admin.categories.imageLight')}
          value={form.icon}
          onChange={(next) => patch({ icon: next })}
          folder="/categories/icons"
          helperText={t('admin.categories.imageLightHint')}
        />
      )}
      <DarkIconField value={form.icon_dark} onChange={(next) => patch({ icon_dark: next })} />
      <IconContrastPanel light={form.icon} dark={form.icon_dark} />
    </Stack>
  );
}
