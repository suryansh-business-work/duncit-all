import { MenuItem, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CATEGORY_LIMITS, type CategoryFieldErrors } from '../category/category.validation';
import type { FormState } from '../queries';

export interface FieldsProps {
  form: FormState;
  patch: (next: Partial<FormState>) => void;
  errors: CategoryFieldErrors;
}

/** Name, sort order and (on an existing record) status. */
export function BasicsFields({ form, patch, errors }: Readonly<FieldsProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <TextField
        label={t('shell.common.name')}
        value={form.name}
        onChange={(e) => patch({ name: e.target.value })}
        fullWidth
        required
        error={!!errors.name}
        helperText={errors.name}
        slotProps={{ htmlInput: { maxLength: CATEGORY_LIMITS.name.max } }}
        data-testid="category-form-name"
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField
          label={t('admin.podPlans.sortOrder')}
          type="number"
          value={form.sort_order}
          onChange={(e) => patch({ sort_order: Number(e.target.value) || 0 })}
          error={!!errors.sort_order}
          helperText={errors.sort_order}
          slotProps={{ htmlInput: { min: CATEGORY_LIMITS.sortOrder.min, max: CATEGORY_LIMITS.sortOrder.max } }}
          sx={{ flex: 1 }}
        />
        {form.id && (
          <TextField
            label={t('shell.common.status')}
            select
            value={form.is_active ? 'active' : 'inactive'}
            onChange={(e) => patch({ is_active: e.target.value === 'active' })}
            sx={{ flex: 1 }}
            data-testid="category-form-status"
          >
            <MenuItem value="active" data-testid="category-form-status-active">{t('admin.profile.active')}</MenuItem>
            <MenuItem value="inactive" data-testid="category-form-status-inactive">{t('admin.profile.inactive')}</MenuItem>
          </TextField>
        )}
      </Stack>
    </Stack>
  );
}

export function DescriptionField({ form, patch, errors }: Readonly<FieldsProps>) {
  const { t } = useTranslation();
  return (
    <TextField
      label={t('shell.common.description')}
      value={form.description}
      onChange={(e) => patch({ description: e.target.value })}
      multiline
      minRows={3}
      fullWidth
      error={!!errors.description}
      helperText={errors.description}
    />
  );
}

/** One media URL per line; the server stores .mp4/.mov/.webm as VIDEO. */
export function GalleryField({ form, patch, errors }: Readonly<FieldsProps>) {
  const { t } = useTranslation();
  return (
    <TextField
      label={t('admin.categories.media')}
      value={form.mediaText}
      onChange={(e) => patch({ mediaText: e.target.value })}
      multiline
      minRows={4}
      error={!!errors.mediaText}
      helperText={errors.mediaText ?? t('admin.categories.mediaHint')}
      fullWidth
      data-testid="category-form-media"
    />
  );
}
