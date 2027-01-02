import { Chip, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  items: ReadonlyArray<{ value: number; key: string; label: string }>;
  value: number;
  onChange: (value: number) => void;
  onAdd: () => void;
}

/** The phone layout's variant switcher: a chip per variant, then "Add variant". Native twin: VariantsStep. */
export default function VariantPicker({ items, value, onChange, onAdd }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5}>
      <Stack
        direction="row"
        role="group"
        aria-label={t('partners.listProductsPage.stepVariants')}
        useFlexGap
        spacing={1}
        sx={{ flexWrap: 'wrap' }}
      >
        {items.map((item) => (
          <Chip
            key={item.key}
            label={item.label}
            clickable
            color={item.value === value ? 'primary' : 'default'}
            aria-pressed={item.value === value}
            onClick={() => onChange(item.value)}
          />
        ))}
      </Stack>
      <DuncitButton variant="outlined" fullWidth startIcon={<AddIcon />} onClick={onAdd}>
        {t('partners.listProductsPage.addVariant')}
      </DuncitButton>
    </Stack>
  );
}
