import { useEffect, useRef } from 'react';
import { InputAdornment, IconButton, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Opened from the header's search icon: the box takes the focus once, as
   * the tap asked — never on a plain visit to the Studio. */
  focusOnOpen?: boolean;
}

/** The Studio search box — the twin of the Partner sidebar's "Search menu…". */
export default function StudioSearchField({ value, onChange, focusOnOpen = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusOnOpen) inputRef.current?.focus();
  }, [focusOnOpen]);
  return (
    <TextField
      fullWidth
      size="small"
      inputRef={inputRef}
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
