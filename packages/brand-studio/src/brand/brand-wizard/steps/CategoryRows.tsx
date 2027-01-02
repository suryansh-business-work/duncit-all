import { Card, Divider, Stack, Typography } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  categories: string[];
  locked: boolean;
  onRemove: (category: string) => void;
}

/** The chosen categories as rows of one card, as the member app draws them. */
export default function CategoryRows({ categories, locked, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const remove = t('partners.ecommBrandPage.remove');
  return (
    <Card sx={{ borderRadius: `${radii.xl}px`, px: `${spacing.card}px` }} data-testid="brand-wizard-category-list">
      <Stack divider={<Divider flexItem />}>
        {categories.map((category) => (
          <Stack key={category} direction="row" spacing={`${spacing.md}px`} sx={{ alignItems: 'center', minHeight: 52 }}>
            <Typography variant="subtitle2" sx={{ flex: 1, minWidth: 0, fontWeight: 700, overflowWrap: 'anywhere' }}>
              {category}
            </Typography>
            {locked ? null : (
              <DuncitButton size="small" color="error" aria-label={`${remove}, ${category}`} onClick={() => onRemove(category)}>
                {remove}
              </DuncitButton>
            )}
          </Stack>
        ))}
      </Stack>
    </Card>
  );
}
