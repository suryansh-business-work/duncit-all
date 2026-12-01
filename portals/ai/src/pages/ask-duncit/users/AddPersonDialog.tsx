import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Autocomplete, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useDebouncedValue } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { ASK_DUNCIT_PEOPLE } from '../shared/accessQueries';
import type { Person } from '../shared/accessTypes';

interface Props {
  onClose: () => void;
  onPick: (userId: string) => void;
}

const MIN_CHARS = 2;
const labelOf = (person: Person) => [person.name, person.username && `@${person.username}`].filter(Boolean).join(' · ') || person.id;

/** Finds the account to set access for — someone who has not used the assistant yet included. */
export default function AddPersonDialog({ onClose, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Person | null>(null);
  const term = useDebouncedValue(search.trim(), 300);
  const ready = term.length >= MIN_CHARS;
  const { data, loading, error } = useQuery<{ askDuncitPeople: Person[] }>(ASK_DUNCIT_PEOPLE, { variables: { search: term }, skip: !ready });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="ask-duncit-add-person">
      <DialogTitle id="ask-duncit-add-person">{t('ai.askDuncit.users.addTitle')}</DialogTitle>
      <DialogContent>
        <Autocomplete<Person>
          value={picked}
          onChange={(_event, next) => setPicked(next)}
          onInputChange={(_event, next) => setSearch(next)}
          options={ready ? data?.askDuncitPeople ?? [] : []}
          loading={loading}
          filterOptions={(people) => people}
          getOptionLabel={labelOf}
          getOptionKey={(person) => person.id}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          noOptionsText={t(ready ? 'ai.askDuncit.users.noMatch' : 'ai.askDuncit.users.typeMore')}
          renderInput={(props) => (
            <TextField {...props} autoFocus label={t('ai.askDuncit.users.find')} error={Boolean(error)} helperText={t(error ? 'ai.askDuncit.loadFailed' : 'ai.askDuncit.users.findHint')} sx={{ mt: 1 }} />
          )}
        />
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('ai.askDuncit.cancel')}</DuncitButton>
        <DuncitButton variant="contained" disabled={!picked} onClick={() => picked && onPick(picked.id)}>
          {t('ai.askDuncit.users.open')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
