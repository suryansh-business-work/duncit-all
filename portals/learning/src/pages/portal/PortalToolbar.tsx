import { Chip, InputAdornment, MenuItem, Stack, TextField } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import SearchIcon from '@mui/icons-material/Search';
import { useTranslation } from '@duncit/shell';
import LanguageToggle from '../../components/LanguageToggle';
import type { LearningLanguage, LearningPlaylistSummary } from '../../lib/types';

export interface PortalToolbarProps {
  language: LearningLanguage;
  onLanguage: (language: LearningLanguage) => void;
  text: string;
  onText: (text: string) => void;
  playlists: readonly LearningPlaylistSummary[];
  onJump: (slug: string) => void;
  incompleteOnly: boolean;
  onIncompleteOnly: (next: boolean) => void;
}

/** Above a console's playlists: the video language, the search, the jump menu and "Incomplete only". */
export default function PortalToolbar({ language, onLanguage, text, onText, playlists, onJump, incompleteOnly, onIncompleteOnly }: Readonly<PortalToolbarProps>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <LanguageToggle value={language} onChange={onLanguage} />
      <TextField
        type="search"
        size="small"
        label={t('learning.portal.searchLabel')}
        value={text}
        onChange={(event) => onText(event.target.value)}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
      />
      {playlists.length > 1 && (
        <TextField select size="small" label={t('learning.portal.jumpLabel')} value="" onChange={(event) => onJump(event.target.value)} sx={{ minWidth: (theme) => theme.spacing(26) }}>
          {playlists.map((entry) => (
            <MenuItem key={entry.slug} value={entry.slug}>
              {entry.playlist ?? t('learning.portal.unfiled')}
            </MenuItem>
          ))}
        </TextField>
      )}
      <Chip
        clickable
        color={incompleteOnly ? 'primary' : 'default'}
        variant={incompleteOnly ? 'filled' : 'outlined'}
        icon={incompleteOnly ? <CheckIcon /> : undefined}
        label={t('learning.portal.incompleteOnly')}
        aria-pressed={incompleteOnly}
        onClick={() => onIncompleteOnly(!incompleteOnly)}
      />
    </Stack>
  );
}
