import { useNavigate } from 'react-router';
import { InputAdornment, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/SearchRounded';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  locationId?: string;
  zoneName?: string;
  /** Disabled when there are no clubs/pods to search. */
  disabled?: boolean;
}

/** Home-page search launcher — the pill at the top of Home. Tapping it opens
 * the full Search experience (clubs, pods, categories, suggestions, sort &
 * filter) at /search. Native twin: HomeSearchRow's pill. */
export default function HomeSearch({ disabled }: Readonly<Props>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const open = () => {
    if (!disabled) navigate('/search');
  };

  return (
    <TextField
      data-testid="home-search"
      fullWidth
      disabled={disabled}
      placeholder={t('mweb.home.searchPods')}
      onClick={open}
      // Enter/Space, never focus: moving to Search on focus changed the page
      // under a keyboard user who only tabbed through (3.2.1).
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      }}
      sx={{
        '& .MuiOutlinedInput-root': {
          height: 56,
          borderRadius: 999,
          pl: 2,
          pr: 8,
          bgcolor: 'background.paper',
          cursor: disabled ? 'default' : 'pointer',
        },
        '& .MuiOutlinedInput-notchedOutline, & .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline':
          { borderColor: 'var(--duncit-card-border)' },
        '& .MuiOutlinedInput-input': { cursor: 'inherit', fontSize: 16, pl: 1 },
        '& .MuiOutlinedInput-input::placeholder': { color: 'text.secondary', opacity: 1 },
      }}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon sx={{ fontSize: 24, color: 'text.secondary' }} />
            </InputAdornment>
          ),
        },

        htmlInput: {
          'aria-label': 'Search Duncit',
          enterKeyHint: 'search',
          readOnly: true,
          'data-testid': 'home-search-input',
        }
      }} />
  );
}
