import { Box, InputAdornment, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import ClearIcon from '@mui/icons-material/Clear';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitIconButton } from '@duncit/buttons';
import type { KeyboardEvent, Ref } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import type { SearchMode } from './types';

interface Props {
  mode: SearchMode;
  onMode: (mode: SearchMode) => void;
  text: string;
  onText: (text: string) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  inputRef: Ref<HTMLInputElement>;
  listId: string;
  /** The id of the row the arrow keys are on, or undefined while the list is empty. */
  activeId: string | undefined;
}

/** The text box and the Search / Ask AI switch. The box keeps focus while the list is walked with the arrows. */
export function SearchBox({ mode, onMode, text, onText, onKeyDown, inputRef, listId, activeId }: Readonly<Props>) {
  const { t } = useTranslation();
  const placeholder = t(mode === 'ai' ? 'shell.globalSearch.placeholderAi' : 'shell.globalSearch.placeholder');
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
      <TextField
        fullWidth
        size="small"
        autoComplete="off"
        value={text}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        inputRef={inputRef}
        sx={{ flex: '1 1 260px' }}
        slotProps={{
          htmlInput: {
            role: 'combobox',
            'aria-label': placeholder,
            'aria-expanded': true,
            'aria-controls': listId,
            'aria-autocomplete': 'list',
            'aria-activedescendant': activeId,
            'data-testid': 'global-search-input',
          },
          input: {
            startAdornment: (
              <InputAdornment position="start">{mode === 'ai' ? <AutoAwesomeIcon fontSize="small" /> : <SearchIcon fontSize="small" />}</InputAdornment>
            ),
            endAdornment: text ? (
              <InputAdornment position="end">
                <DuncitIconButton size="small" aria-label={t('shell.globalSearch.clear')} onClick={() => onText('')} data-testid="global-search-clear">
                  <ClearIcon fontSize="small" />
                </DuncitIconButton>
              </InputAdornment>
            ) : null,
          },
        }}
      />
      <ToggleButtonGroup
        exclusive
        size="small"
        value={mode}
        aria-label={t('shell.globalSearch.mode')}
        onChange={(_, next: SearchMode | null) => next && onMode(next)}
      >
        <ToggleButton value="search" data-testid="global-search-mode-search">
          {t('shell.globalSearch.modeSearch')}
        </ToggleButton>
        <ToggleButton value="ai" data-testid="global-search-mode-ai">
          {t('shell.globalSearch.modeAi')}
        </ToggleButton>
      </ToggleButtonGroup>
    </Box>
  );
}
