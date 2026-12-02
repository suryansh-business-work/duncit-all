import { InputAdornment, IconButton, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  value: string;
  onChange: (value: string) => void;
}

/** The Studio search box — the twin of the Partner sidebar's "Search menu…". */
export default function StudioSearchField({ value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <TextField
      fullWidth
      size="small"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={t('studioMenu.search.placeholder')}
      slotProps={{
        htmlInput: { 'aria-label': t('studioMenu.search.label'), 'data-testid': 'studio-search', enterKeyHint: 'search' },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" aria-hidden />
            </InputAdornment>
          ),
          endAdornment: value ? (
            <InputAdornment position="end">
              <IconButton size="small" aria-label={t('studioMenu.search.clear')} onClick={() => onChange('')} data-testid="studio-search-clear">
                <CloseIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : undefined,
        },
      }}
    />
  );
}
