import { useMemo, useState, type HTMLAttributes, type Key } from 'react';
import { useQuery } from '@apollo/client/react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Autocomplete, ListItemText, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { useDebouncedValue } from '@duncit/ui';
import { PEOPLE, type Person } from './queries';

interface Props<T extends FieldValues> {
  control: Control<T, unknown, T>;
  /** A `string[]` field: the ids of the people. */
  name: Path<T>;
  label: string;
  hint: string;
  /** Holds one person: picking another replaces them. */
  single?: boolean;
  /** Names already known for ids the field starts with. */
  names?: Readonly<Record<string, string>>;
}

/** Where the directory starts to answer with something useful. */
const MIN_SEARCH = 2;

const NO_NAMES: Readonly<Record<string, string>> = {};
// What was typed instead of picked stands for itself: an id.
const toPerson = (option: string | Person): Person => (typeof option === 'string' ? { id: option.trim(), name: option.trim(), email: '' } : option);
const labelOf = (option: string | Person): string => toPerson(option).name;
const keyOf = (option: string | Person): string => toPerson(option).id;
const sameId = (option: Person, value: string | Person): boolean => option.id === toPerson(value).id;
// The server already searched: filtering again here would drop a match by email.
const asFound = (options: Person[]): Person[] => options;

type OptionProps = HTMLAttributes<HTMLLIElement> & { key: Key };

function renderPerson({ key, ...props }: OptionProps, person: Person) {
  return (
    <li key={key} {...props}>
      <ListItemText primary={person.name} secondary={person.email} />
    </li>
  );
}

/**
 * People, searched by name or email. Somebody the staff directory does not list
 * can be given by user id: type it and press Enter.
 */
export default function PeopleField<T extends FieldValues>({ control, name, label, hint, single = false, names = NO_NAMES }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const search = useDebouncedValue(input.trim());
  const short = search.length < MIN_SEARCH;
  const { data, loading } = useQuery(PEOPLE, { variables: { search }, skip: short });
  const options = useMemo(() => (short ? [] : (data?.coworkers ?? [])), [data, short]);
  const personOf = (id: string): Person => ({ id, name: picked[id] ?? names[id] ?? id, email: '' });

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, value, onChange, onBlur }, fieldState }) => (
        <Autocomplete<Person, true, false, true>
          multiple
          freeSolo
          autoSelect
          options={options}
          value={(value as string[]).map(personOf)}
          loading={loading}
          filterOptions={asFound}
          getOptionLabel={labelOf}
          getOptionKey={keyOf}
          isOptionEqualToValue={sameId}
          renderOption={renderPerson}
          onInputChange={(_event, next) => setInput(next)}
          onChange={(_event, next) => {
            const chosen = next.map(toPerson);
            setPicked((before) => ({ ...before, ...Object.fromEntries(chosen.map((person) => [person.id, person.name])) }));
            const ids = [...new Set(chosen.map((person) => person.id))];
            onChange(single ? ids.slice(-1) : ids);
          }}
          onBlur={onBlur}
          renderInput={(params) => (
            <TextField
              {...params}
              inputRef={ref}
              label={label}
              placeholder={t('simulatorAdmin.people.placeholder')}
              error={!!fieldState.error}
              helperText={fieldState.error?.message ?? hint}
            />
          )}
        />
      )}
    />
  );
}
