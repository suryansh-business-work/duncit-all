import { useState, type FormEvent } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, MenuItem, Stack, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { KIND_FILTERS, KIND_LABEL, PLACE_LABEL, type DrivePlace } from '../copy';
import { GOOGLE_SHARED_DRIVES, type DriveKind, type DriveSharedDrive } from '../queries';
import { placeOfDrive } from './listing';

const PLACES = ['MY_DRIVE', 'SHARED_WITH_ME', 'ALL'] as const;

interface Props {
  place: DrivePlace;
  kind: DriveKind | null;
  text: string;
  onPlace: (place: DrivePlace) => void;
  onKind: (kind: DriveKind | null) => void;
  onSearch: (text: string) => void;
}

/** Where to look (My Drive, Shared with me, everything or a Shared Drive), a search over names and contents, and the kind to show. */
export default function BrowseToolbar({ place, kind, text, onPlace, onKind, onSearch }: Readonly<Props>) {
  const { t } = useTranslation();
  const drives = useQuery<{ googleSharedDrives: DriveSharedDrive[] }>(GOOGLE_SHARED_DRIVES, { fetchPolicy: 'cache-first' }).data?.googleSharedDrives ?? [];
  const [draft, setDraft] = useState(text);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(draft.trim());
  };

  return (
    <Stack spacing={1.5}>
      <Stack component="form" direction={{ xs: 'column', md: 'row' }} spacing={1} onSubmit={submit} role="search" aria-label={t('marketing.googleDrive.searchLabel')}>
        <TextField
          select
          size="small"
          label={t('marketing.googleDrive.place')}
          value={place}
          onChange={(event) => onPlace(event.target.value as DrivePlace)}
          sx={{ minWidth: 220 }}
          slotProps={{ htmlInput: { 'data-testid': 'drive-place' } }}
        >
          {PLACES.map((value) => (
            <MenuItem key={value} value={value}>
              {t(PLACE_LABEL[value])}
            </MenuItem>
          ))}
          {drives.map((drive) => (
            <MenuItem key={drive.id} value={placeOfDrive(drive.id)}>
              {t('marketing.googleDrive.placeSharedDrive', { vars: { name: drive.name } })}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          type="search"
          label={t('marketing.googleDrive.search')}
          placeholder={t('marketing.googleDrive.searchPlaceholder')}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          sx={{ flex: 1 }}
          slotProps={{ htmlInput: { 'data-testid': 'drive-search', maxLength: 200 } }}
        />
        <DuncitButton type="submit" variant="outlined" startIcon={<SearchIcon />} data-testid="drive-search-go">
          {t('marketing.googleDrive.searchGo')}
        </DuncitButton>
      </Stack>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} role="group" aria-label={t('marketing.googleDrive.kindFilter')}>
        {KIND_FILTERS.map((value) => (
          <Chip
            key={value ?? 'all'}
            label={value ? t(KIND_LABEL[value]) : t('marketing.googleDrive.kindAll')}
            color={kind === value ? 'primary' : 'default'}
            variant={kind === value ? 'filled' : 'outlined'}
            onClick={() => onKind(value)}
            aria-pressed={kind === value}
            data-testid={`drive-kind-${value ?? 'all'}`}
          />
        ))}
      </Stack>
    </Stack>
  );
}
