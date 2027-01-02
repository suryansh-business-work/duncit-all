import { useEffect, useRef } from 'react';
import { InputAdornment, IconButton, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Opened from the header's search icon: the box takes the focus once, as
   * the tap asked — never on a plain visit to the Studio. */
  focusOnOpen?: boolean;
  /** A Studio page's own search (its words, already translated, and test id) — the Studio menu's by default. */
  copy?: { label: string; placeholder: string; clear: string; testId: string };
}

/** A borderless white pill; the theme's focus ring still draws on it. */
const PILL_SX = {
  '& .MuiOutlinedInput-root': {
    minHeight: 52,
    borderRadius: `${radii.pill}px`,
    bgcolor: 'background.paper',
  },
  '& .MuiOutlinedInput-notchedOutline': { borderColor: 'transparent' },
} as const;

/** The Studio search box — the twin of the Partner sidebar's "Search menu…". */
export default function StudioSearchField({ value, onChange, focusOnOpen = false, copy }: Readonly<Props>) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusOnOpen) inputRef.current?.focus();
  }, [focusOnOpen]);
  const words = copy ?? {
    label: t('studioMenu.search.label'),
    placeholder: t('studioMenu.search.placeholder'),
    clear: t('studioMenu.search.clear'),
    testId: 'studio-search',
  };
  return (
    <TextField
      fullWidth
      size="small"
      inputRef={inputRef}
      value={value}
      sx={PILL_SX}
      onChange={(event) => onChange(event.target.value)}
      placeholder={words.placeholder}
      slotProps={{
        htmlInput: { 'aria-label': words.label, 'data-testid': words.testId, enterKeyHint: 'search' },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" aria-hidden />
            </InputAdornment>
          ),
          endAdornment: value ? (
            <InputAdornment position="end">
              <IconButton size="small" aria-label={words.clear} onClick={() => onChange('')} data-testid={`${words.testId}-clear`}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : undefined,
        },
      }}
    />
  );
}
