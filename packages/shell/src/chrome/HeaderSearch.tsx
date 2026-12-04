import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Autocomplete, Box, InputAdornment, TextField, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import { createFilterOptions } from '@mui/material/Autocomplete';
import SearchIcon from '@mui/icons-material/Search';
import type { AppNavItem, SearchItem } from '../types';

const filterOptions = createFilterOptions<SearchItem>({
  stringify: (option) => [option.label, option.to, option.section ?? '', ...(option.keywords ?? [])].join(' '),
});

/** Flattens the sidebar nav tree into search entries (leaf label + parent section). */
export function deriveSearchItems(nav: AppNavItem[], section?: string): SearchItem[] {
  return nav.flatMap((item) => {
    const children = item.children?.length ? deriveSearchItems(item.children, item.label) : [];
    if (!item.to) return children;
    return [{ label: item.label, to: item.to, section, ...(item.keywords ? { keywords: item.keywords } : {}) }, ...children];
  });
}

/** '/' only focuses the search when the user isn't already typing somewhere. */
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export interface HeaderSearchProps {
  /** Explicit search entries; derived from `nav` when omitted. */
  items?: SearchItem[];
  /** Nav tree to derive entries from when `items` isn't passed. */
  nav?: AppNavItem[];
  placeholder?: string;
  autoFocus?: boolean;
  /** The always-mounted header instance owns the '/' shortcut; overlays opt out. */
  disableSlashShortcut?: boolean;
  /** Called after navigating to a picked result (e.g. close the mobile overlay). */
  onNavigated?: () => void;
  /**
   * Orders and filters the entries for what was typed, in place of the default
   * substring match — a portal whose search must rank exactly like its apps
   * (the Partner app's Studio search) passes its own. An empty query may return
   * entries too (recent pages).
   */
  rank?: SearchRanker;
}

/** `HeaderSearchProps.rank`: the entries to list, best first, for a query. */
export type SearchRanker = (items: SearchItem[], query: string) => SearchItem[];

/** Config-driven global search rendered in the AppBar: pick a result to navigate. */
export function HeaderSearch({
  items,
  nav,
  placeholder,
  autoFocus,
  disableSlashShortcut,
  onNavigated,
  rank,
}: Readonly<HeaderSearchProps>) {
  const { t } = useTranslation();
  const label = placeholder ?? t('shell.chrome.search');
  const navigate = useNavigate();
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const options = useMemo(() => (items?.length ? items : deriveSearchItems(nav ?? [])), [items, nav]);

  useEffect(() => {
    if (disableSlashShortcut) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/') return;
      const target = event.target as HTMLElement | null;
      if (target && (TYPING_TAGS.has(target.tagName) || target.isContentEditable)) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    globalThis.window.addEventListener('keydown', onKey);
    return () => globalThis.window.removeEventListener('keydown', onKey);
  }, [disableSlashShortcut]);

  return (
    <Autocomplete
      size="small"
      options={options}
      value={null}
      inputValue={inputValue}
      filterOptions={rank ? (all, state) => rank(all, state.inputValue) : filterOptions}
      getOptionLabel={(option) => option.label}
      onInputChange={(_, nextValue) => setInputValue(nextValue)}
      onChange={(_, option) => {
        if (!option) return;
        setInputValue('');
        navigate(option.to);
        onNavigated?.();
      }}
      blurOnSelect
      noOptionsText="No matches"
      sx={{ width: '100%', maxWidth: 420, '& .MuiInputBase-root': { bgcolor: 'background.default' } }}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={label}
          // Only the mobile search overlay passes it, as the user opens that overlay.
          // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the search overlay the user just opened (WCAG 2.4.3)
          autoFocus={autoFocus}
          inputRef={inputRef}
          slotProps={{
            ...params.slotProps,
            // A placeholder vanishes on the first keystroke and is no label.
            htmlInput: { ...params.slotProps.htmlInput, 'aria-label': label, 'data-testid': 'shell-header-search' },
            input: {
              ...params.slotProps.input,
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }
          }}
        />
      )}
      renderOption={(props, option) => (
        <Box component="li" {...props} key={option.to} data-testid={`shell-header-search-option-${option.to}`} sx={{ alignItems: 'flex-start' }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" noWrap sx={{
              fontWeight: 700
            }}>
              {option.label}
            </Typography>
            <Typography
              variant="caption"
              noWrap
              sx={{
                color: "text.secondary",
                display: 'block'
              }}>
              {option.section ? `${option.section} · ${option.to}` : option.to}
            </Typography>
          </Box>
        </Box>
      )}
    />
  );
}
