import { Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

/** The picker's "All brands" value. */
export const ALL_BRANDS = '';

interface Props {
  brands: readonly { id: string; brand_name: string }[];
  value: string;
  onChange: (brandId: string) => void;
  testId: string;
}

/** One brand or all of them; hidden for a single brand. Native twin: brand-studio/BrandPickerChips. */
export default function BrandPickerChips({ brands, value, onChange, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  if (brands.length < 2) return null;
  const options = [{ id: ALL_BRANDS, brand_name: t('partners.brandPicker.all') }, ...brands];
  return (
    <Stack spacing={1} role="group" aria-labelledby={`${testId}-label`}>
      <Typography id={`${testId}-label`} variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
        {t('partners.brandPicker.label')}
      </Typography>
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        {options.map((brand) => {
          const active = brand.id === value;
          return (
            <Chip
              key={brand.id || 'all'}
              label={brand.brand_name}
              color={active ? 'primary' : 'default'}
              variant={active ? 'filled' : 'outlined'}
              aria-pressed={active}
              onClick={() => onChange(brand.id)}
              data-testid={`${testId}-${brand.id || 'all'}`}
            />
          );
        })}
      </Stack>
    </Stack>
  );
}
