import { Autocomplete, Box, TextField, Typography } from '@mui/material';
import type { Facet, WaRef } from '../browser.gql';

interface Props {
  label: string;
  placeholder: string;
  options: readonly Facet[];
  value: WaRef | null;
  onChange: (next: WaRef | null) => void;
}

interface Option {
  value: string;
  label: string;
  count: number | null;
}

/** The chosen one may be past the facet's limit; it is offered too so the box can show it. */
function withChosen(options: readonly Facet[], value: WaRef | null): Option[] {
  const list: Option[] = [...options];
  if (value && !options.some((option) => option.value === value.jid)) list.unshift({ value: value.jid, label: value.name, count: null });
  return list;
}

/** Pick one group or community, with how many extracted people each holds. */
export default function FacetPicker({ label, placeholder, options, value, onChange }: Readonly<Props>) {
  const all = withChosen(options, value);
  return (
    <Autocomplete<Option>
      size="small"
      sx={{ minWidth: 220, flex: { xs: '1 1 100%', sm: '0 1 280px' } }}
      options={all}
      value={all.find((option) => option.value === value?.jid) ?? null}
      getOptionKey={(option) => option.value}
      getOptionLabel={(option) => option.label || option.value}
      isOptionEqualToValue={(option, chosen) => option.value === chosen.value}
      onChange={(_event, next) => onChange(next ? { jid: next.value, name: next.label || next.value } : null)}
      renderOption={({ key, ...props }, option) => (
        <Box component="li" key={key} {...props}>
          <Typography variant="body2" sx={{ flex: 1 }}>
            {option.label || option.value}
          </Typography>
          {option.count === null ? null : (
            <Typography variant="caption" sx={{ color: 'text.secondary', pl: 1 }}>
              {option.count}
            </Typography>
          )}
        </Box>
      )}
      renderInput={(params) => <TextField {...params} label={label} placeholder={placeholder} />}
    />
  );
}
