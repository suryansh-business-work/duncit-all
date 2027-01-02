import { useState } from 'react';
import {
  FormHelperText,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import { CategoryIconLayout, CategoryIconPosition, FormState } from './queries';
import { useTranslation } from '@duncit/shell';
import { CATEGORY_LIMITS, type CategoryFieldErrors } from './category/category.validation';

/** Server default applied the first time an admin edits a surface's layout. */
const DEFAULT_ICON_LAYOUT: CategoryIconLayout = { position: 'TOP', width: 40, height: 40 };

type Translate = ReturnType<typeof useTranslation>['t'];

const positionOptions = (t: Translate): ReadonlyArray<{ value: CategoryIconPosition; label: string }> => [
  { value: 'TOP', label: t('admin.categories.layoutTop') },
  { value: 'LEFT', label: t('admin.categories.layoutLeft') },
  { value: 'RIGHT', label: t('admin.categories.layoutRight') },
  { value: 'BOTTOM', label: t('admin.categories.layoutBottom') },
];

type IconSurface = 'MWEB' | 'NATIVE';

const SURFACES: readonly IconSurface[] = ['MWEB', 'NATIVE'];

const LAYOUT_KEY: Record<IconSurface, 'icon_layout_mweb' | 'icon_layout_native'> = {
  MWEB: 'icon_layout_mweb',
  NATIVE: 'icon_layout_native',
};

const SIZE_INPUT = { min: CATEGORY_LIMITS.iconSize.min, max: CATEGORY_LIMITS.iconSize.max };

const surfaceHasError = (errors: CategoryFieldErrors, surface: IconSurface) =>
  Object.keys(errors).some((key) => key.startsWith(`${LAYOUT_KEY[surface]}.`));

interface Props {
  form: FormState;
  onFormChange: (form: FormState) => void;
  /** Keyed `icon_layout_mweb.width` etc. A surface holding one is drawn red on its toggle. */
  errors?: CategoryFieldErrors;
}

/**
 * Icon layout controls for a CATEGORY-level category. The surface toggle picks
 * which layout (`icon_layout_mweb` vs `icon_layout_native`) the position/size
 * controls below edit; mWeb and Native are configured independently.
 */
export default function IconLayoutSection({ form, onFormChange, errors = {} }: Readonly<Props>) {
  const { t } = useTranslation();
  const [surface, setSurface] = useState<IconSurface>('MWEB');
  const key = LAYOUT_KEY[surface];
  const layout = form[key] ?? DEFAULT_ICON_LAYOUT;
  const widthError = errors[`${key}.width`];
  const heightError = errors[`${key}.height`];

  const patchLayout = (patch: Partial<CategoryIconLayout>) => {
    onFormChange({ ...form, [key]: { ...layout, ...patch } });
  };

  return (
    <Stack spacing={2}>
      <FormHelperText>{t('admin.categories.iconSurfaceHint')}</FormHelperText>
      <ToggleButtonGroup
        value={surface}
        exclusive
        size="small"
        onChange={(_event, next: IconSurface | null) => {
          if (next) setSurface(next);
        }}
      >
        {SURFACES.map((value) => {
          const bad = surfaceHasError(errors, value);
          return (
            <ToggleButton
              key={value}
              value={value}
              data-testid={`category-icon-surface-${value}`}
              data-error={bad ? 'true' : undefined}
              sx={bad ? { color: 'error.main', borderColor: 'error.main' } : undefined}
            >
              {value === 'MWEB' ? 'mWeb' : t('admin.categories.layoutNative')}
            </ToggleButton>
          );
        })}
      </ToggleButtonGroup>
      <ToggleButtonGroup
        value={layout.position}
        exclusive
        size="small"
        onChange={(_event, next: CategoryIconPosition | null) => {
          if (next) patchLayout({ position: next });
        }}
      >
        {positionOptions(t).map((opt) => (
          <ToggleButton key={opt.value} value={opt.value} data-testid={`category-icon-position-${opt.value}`}>
            {opt.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField
          label={t('admin.categories.iconWidth')}
          type="number"
          value={layout.width}
          onChange={(e) => patchLayout({ width: Number(e.target.value) || 0 })}
          error={!!widthError}
          helperText={widthError ?? 'px'}
          slotProps={{ htmlInput: SIZE_INPUT }}
          sx={{ flex: 1 }}
        />
        <TextField
          label={t('admin.categories.iconHeight')}
          type="number"
          value={layout.height}
          onChange={(e) => patchLayout({ height: Number(e.target.value) || 0 })}
          error={!!heightError}
          helperText={heightError ?? 'px'}
          slotProps={{ htmlInput: SIZE_INPUT }}
          sx={{ flex: 1 }}
        />
      </Stack>
    </Stack>
  );
}
