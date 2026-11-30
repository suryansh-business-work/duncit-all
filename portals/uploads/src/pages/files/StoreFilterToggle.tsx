import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { MEDIA_STORE, vocabularyLabel } from '../../lib/labels';
import { STORE_FILTERS, type StoreFilter } from './useFilesParams';

interface StoreFilterToggleProps {
  store: StoreFilter;
  onChange: (store: StoreFilter) => void;
}

/** All / ImageKit / VPS — the store both the table and the file manager show. One is always picked. */
export default function StoreFilterToggle({ store, onChange }: Readonly<StoreFilterToggleProps>) {
  const { t } = useTranslation();
  const labelOf = (value: StoreFilter) => (value === 'ALL' ? t('uploads.files.storeAll') : vocabularyLabel(MEDIA_STORE, value, t));
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={store}
      aria-label={t('uploads.files.storeLabel')}
      onChange={(_event, next: StoreFilter | null) => {
        if (next !== null) onChange(next);
      }}
    >
      {STORE_FILTERS.map((value) => (
        <ToggleButton key={value} value={value} data-testid={`uploads-store-${value}`}>
          {labelOf(value)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
