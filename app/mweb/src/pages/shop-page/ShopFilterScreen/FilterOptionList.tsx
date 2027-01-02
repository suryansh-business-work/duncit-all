import { FormControlLabel, Radio, RadioGroup } from '@mui/material';
import type { Option } from '../ShopCategorySlider';

interface Props {
  options: readonly Option[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  idPrefix: string;
}

/** One dimension's choices: a full-width radio row each. */
export default function FilterOptionList({ options, value, onChange, label, idPrefix }: Readonly<Props>) {
  return (
    <RadioGroup aria-label={label} name={idPrefix} value={value} onChange={(_event, next) => onChange(next)}>
      {options.map(([id, name]) => (
        <FormControlLabel
          key={id || 'all'}
          value={id}
          data-testid={`${idPrefix}-${id || 'all'}`}
          control={<Radio />}
          label={name}
          slotProps={{ typography: { sx: { fontSize: 15, fontWeight: value === id ? 700 : 500 } } }}
          sx={{ minHeight: 52, m: 0, gap: 0.5, borderBottom: 1, borderColor: 'divider' }}
        />
      ))}
    </RadioGroup>
  );
}
