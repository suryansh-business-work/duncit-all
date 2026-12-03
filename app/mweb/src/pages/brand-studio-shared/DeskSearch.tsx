import { InputAdornment, TextField } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  testId: string;
}

/** The table's search box. Native twin: brand-studio/DeskSearch. */
export default function DeskSearch({ value, onChange, label, testId }: Readonly<Props>) {
  return (
    <TextField
      type="search"
      size="small"
      fullWidth
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{
        htmlInput: { 'data-testid': testId },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRoundedIcon fontSize="small" />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
