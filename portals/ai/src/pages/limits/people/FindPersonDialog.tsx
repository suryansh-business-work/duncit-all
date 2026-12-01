import { useId, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Autocomplete, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';
import { useDebouncedValue } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { AI_LIMIT_ALLOWANCE, AI_LIMIT_FIND_PEOPLE, type Allowance } from '../queries';

interface Person {
  id: string;
  name: string;
  email: string;
}

interface Props {
  onClose: () => void;
  /** The picked person's allowance, ready to change. */
  onPick: (row: Allowance) => void;
}

const MIN_LETTERS = 2;
const labelOf = (person: Person): string => (person.name ? `${person.name} · ${person.email}` : person.email);

/** Finds somebody by name or email — also one who has not used AI yet — to set their limit. */
export default function FindPersonDialog({ onClose, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const titleId = useId();
  const [typed, setTyped] = useState('');
  const search = useDebouncedValue(typed.trim(), 300);
  const { data, loading } = useQuery<{ aiLimitFindPeople: Person[] }>(AI_LIMIT_FIND_PEOPLE, { variables: { search }, skip: search.length < MIN_LETTERS });

  const pick = async (person: Person | null) => {
    if (!person) return;
    try {
      const { data: found } = await client.query<{ aiLimitAllowance: Allowance }>({
        query: AI_LIMIT_ALLOWANCE,
        variables: { scope: 'USER', key: person.id },
        fetchPolicy: 'network-only',
      });
      if (found) onPick(found.aiLimitAllowance);
    } catch (error) {
      notifyError(parseApiError(error, t('ai.limits.loadFailed')));
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{t('ai.limits.people.setFor')}</DialogTitle>
      <DialogContent>
        <Autocomplete<Person>
          options={data?.aiLimitFindPeople ?? []}
          loading={loading}
          // The server already matched by name and email.
          filterOptions={(options) => options}
          getOptionLabel={labelOf}
          getOptionKey={(person) => person.id}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          noOptionsText={search.length < MIN_LETTERS ? t('ai.limits.people.typeMore') : t('ai.limits.people.noMatch')}
          onInputChange={(_event, value) => setTyped(value)}
          onChange={(_event, person) => {
            pick(person).catch(() => undefined);
          }}
          renderInput={(params) => <TextField {...params} label={t('ai.limits.people.findLabel')} margin="dense" />}
        />
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('ai.limits.cancel')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
