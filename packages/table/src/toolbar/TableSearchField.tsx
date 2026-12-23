import { useState } from 'react';
import ClearIcon from '@mui/icons-material/Clear';
import SearchIcon from '@mui/icons-material/Search';
import TuneIcon from '@mui/icons-material/Tune';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../i18n';
import type { TableSearchControl } from '../search/useTableSearch';
import { SearchSettingsPopover } from './SearchSettingsPopover';

export interface TableSearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** A fetch is in flight: the box is dead until it lands. */
  loading: boolean;
  /** Without it the box is the plain live-search one: no settings, no Enter or icon search. */
  search?: TableSearchControl;
  /** Empties the box; defaults to setting it to ''. */
  onClear?: () => void;
}

/**
 * The toolbar's search box: the typed text, a clear button and — with a
 * `search` control — the settings button, plus Enter and the search icon as ways to
 * search when the person has asked for that.
 */
export function TableSearchField({ value, onChange, placeholder, loading, search, onClear }: Readonly<TableSearchFieldProps>) {
  const { t } = useTranslation();
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);
  const disabled = loading || Boolean(search?.busy);
  const submitOnly = Boolean(search?.submitOnly);
  const clear = onClear ?? (() => onChange(''));

  const searchIcon = submitOnly ? (
    <Tooltip title={t('shell.table.searchSubmit')}>
      <DuncitIconButton size="small" aria-label={t('shell.table.searchSubmit')} disabled={disabled} onClick={search?.submit}>
        <SearchIcon fontSize="small" />
      </DuncitIconButton>
    </Tooltip>
  ) : (
    <SearchIcon fontSize="small" />
  );

  return (
    <>
      <TextField
        size="small"
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && submitOnly) {
            event.preventDefault();
            search?.submit();
          }
        }}
        slotProps={{
          input: {
            startAdornment: <InputAdornment position="start">{searchIcon}</InputAdornment>,
            endAdornment: value || search ? (
              <InputAdornment position="end">
                {value && (
                  <Tooltip title={t('shell.table.clearSearch')}>
                    <DuncitIconButton size="small" aria-label={t('shell.table.clearSearch')} disabled={disabled} onClick={clear}>
                      <ClearIcon fontSize="small" />
                    </DuncitIconButton>
                  </Tooltip>
                )}
                {search && (
                  <Tooltip title={t('shell.table.searchSettings')}>
                    <DuncitIconButton
                      size="small"
                      aria-label={t('shell.table.searchSettings')}
                      aria-haspopup="dialog"
                      aria-expanded={Boolean(settingsAnchor)}
                      onClick={(event) => setSettingsAnchor(event.currentTarget)}
                    >
                      <TuneIcon fontSize="small" />
                    </DuncitIconButton>
                  </Tooltip>
                )}
              </InputAdornment>
            ) : undefined,
          },
          htmlInput: { 'aria-label': placeholder, 'data-testid': 'table-toolbar-search' },
        }}
      />
      {search && <SearchSettingsPopover anchorEl={settingsAnchor} onClose={() => setSettingsAnchor(null)} search={search} />}
    </>
  );
}
