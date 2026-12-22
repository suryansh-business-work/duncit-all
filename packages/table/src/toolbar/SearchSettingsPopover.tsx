import { useId, useState } from 'react';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Popover from '@mui/material/Popover';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import { useTranslation } from '../i18n';
import {
  SEARCH_DEBOUNCE_MAX_MS,
  SEARCH_DEBOUNCE_MIN_MS,
  SEARCH_DEBOUNCE_STEP_MS,
  clampSearchDebounce,
} from '../search/searchSettings';
import type { TableSearchControl } from '../search/useTableSearch';

interface Props {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  search: TableSearchControl;
}

/**
 * The search box's own settings: how long to wait after typing, whether only
 * Enter / the search icon searches, and — where the console offers it — AI search.
 */
export function SearchSettingsPopover({ anchorEl, onClose, search }: Readonly<Props>) {
  const { t } = useTranslation();
  const { settings, updateSettings, aiAvailable, submitOnly } = search;
  const delayId = useId();
  // What is typed in the delay box, kept as text so a half-typed "1" is not forced to the minimum.
  const [delayText, setDelayText] = useState(String(settings.debounceMs));

  const commitDelay = (raw: string) => {
    const value = clampSearchDebounce(raw.trim() === '' ? Number.NaN : Number(raw));
    updateSettings({ debounceMs: value });
    setDelayText(String(value));
  };

  return (
    <Popover
      open={Boolean(anchorEl)}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      slotProps={{ paper: { 'aria-label': t('shell.table.searchSettings'), sx: { width: 340, maxWidth: '92vw' } } }}
    >
      <Stack spacing={2} sx={{ p: 2 }} data-testid="table-search-settings">
        <Box>
          <TextField
            id={delayId}
            size="small"
            fullWidth
            type="number"
            label={t('shell.table.searchDebounce')}
            value={delayText}
            disabled={submitOnly}
            onChange={(event) => setDelayText(event.target.value)}
            onBlur={(event) => commitDelay(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitDelay(delayText);
            }}
            slotProps={{
              htmlInput: {
                min: SEARCH_DEBOUNCE_MIN_MS,
                max: SEARCH_DEBOUNCE_MAX_MS,
                step: SEARCH_DEBOUNCE_STEP_MS,
                'aria-describedby': `${delayId}-hint`,
              },
            }}
          />
          <FormHelperText id={`${delayId}-hint`}>
            {t('shell.table.searchDebounceHint', { vars: { min: SEARCH_DEBOUNCE_MIN_MS, max: SEARCH_DEBOUNCE_MAX_MS } })}
          </FormHelperText>
        </Box>
        <Box>
          <FormControlLabel
            control={
              <Switch
                checked={submitOnly}
                // AI always waits for Enter or the icon, so the choice is made for it.
                disabled={settings.ai && aiAvailable}
                onChange={(event) => updateSettings({ submitOnly: event.target.checked })}
              />
            }
            label={t('shell.table.searchOnSubmit')}
          />
          <FormHelperText>{t('shell.table.searchOnSubmitHint')}</FormHelperText>
        </Box>
        {aiAvailable && (
          <Box>
            <FormControlLabel
              control={<Switch checked={settings.ai} onChange={(event) => updateSettings({ ai: event.target.checked })} />}
              label={t('shell.table.searchAi')}
            />
            <FormHelperText>{t('shell.table.searchAiHint')}</FormHelperText>
          </Box>
        )}
      </Stack>
    </Popover>
  );
}
