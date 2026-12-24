import { List, ListItemButton, ListItemText } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';

export interface SettingsOption {
  id: string;
  label: string;
  /** A second line: a file size, a time. */
  hint?: string;
  selected?: boolean;
}

interface Props {
  label: string;
  options: readonly SettingsOption[];
  onSelect: (id: string) => void;
}

/** A list of choices where one is marked (quality, language, sleep timer, loop). */
export default function SettingsOptionList({ label, options, onSelect }: Readonly<Props>) {
  return (
    <List dense aria-label={label}>
      {options.map((option) => (
        <ListItemButton key={option.id} selected={option.selected} onClick={() => onSelect(option.id)} aria-current={option.selected ? 'true' : undefined}>
          <ListItemText primary={option.label} secondary={option.hint} />
          {option.selected && <CheckIcon fontSize="small" />}
        </ListItemButton>
      ))}
    </List>
  );
}
