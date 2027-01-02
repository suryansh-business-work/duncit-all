import { Chip } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';

interface Props {
  label: string;
  selected: boolean;
  onClick: () => void;
}

/** One choice as a pill; the picked one is filled and ticked. */
export default function GigChoiceChip({ label, selected, onClick }: Readonly<Props>) {
  return (
    <Chip
      label={label}
      aria-pressed={selected}
      onClick={onClick}
      color={selected ? 'primary' : 'default'}
      icon={selected ? <CheckRoundedIcon /> : undefined}
      sx={{ height: 44, borderRadius: 999, px: 0.5, fontWeight: 600, ...(selected ? null : { bgcolor: 'background.paper' }) }}
    />
  );
}
