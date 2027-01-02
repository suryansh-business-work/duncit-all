import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import CategoryCascadeRows from './CategoryCascadeRows';
import type { SearchCategory } from './useSearchDiscovery';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  open: boolean;
  /** The whole active category tree. */
  categories: SearchCategory[];
  categoryId: string;
  onClose: () => void;
  onSelect: (categoryId: string) => void;
}

const BUTTON_SX = { flex: 1, minHeight: 48, borderRadius: 999 } as const;

export default function SearchFilterSheet({ open, categories, categoryId, onClose, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog
      testId="search-filter-sheet"
      open={open}
      onClose={onClose}
      maxWidth="xs"
      title={t('mweb.search.filterByCategory')}
      actions={
        <Stack direction="row" spacing={1} sx={{ width: '100%' }}>
          <DuncitButton data-testid="search-filter-sheet-reset" onClick={() => onSelect('')} sx={BUTTON_SX}>
            {t('mweb.common.resetFilters')}
          </DuncitButton>
          <DuncitButton data-testid="search-filter-sheet-apply" variant="contained" onClick={onClose} sx={BUTTON_SX}>
            {t('mweb.common.applyFilters')}
          </DuncitButton>
        </Stack>
      }
    >
      {categories.length === 0 ? (
        <Typography data-testid="search-filter-sheet-empty" variant="body2" sx={{ color: 'text.secondary' }}>
          No categories available yet.
        </Typography>
      ) : (
        <CategoryCascadeRows categories={categories} categoryId={categoryId} onSelect={onSelect} />
      )}
    </ResponsiveDialog>
  );
}
