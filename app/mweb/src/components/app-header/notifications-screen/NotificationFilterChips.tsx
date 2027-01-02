import { Chip, Stack } from '@mui/material';
import type { NotificationChip, NotificationFilterKey } from '@duncit/utils';
import { AIRY } from '../../ui-standard/layout';

interface Props {
  chips: NotificationChip[];
  value: NotificationFilterKey;
  onChange: (key: NotificationFilterKey) => void;
}

/** Category filter row. Only categories actually present get a chip — eleven
 * fixed chips would leave most of them permanently empty. */
export default function NotificationFilterChips({ chips, value, onChange }: Readonly<Props>) {
  if (chips.length <= 2) return null;
  return (
    <Stack
      data-testid="notification-filter-chips"
      direction="row"
      spacing={1}
      sx={{
        px: AIRY.gutter,
        pb: 1.25,
        overflowX: 'auto',
        flexWrap: 'nowrap',
        // The screen is a column flex container, so this row would otherwise
        // shrink (default flex-shrink: 1) once the list below outgrows the
        // viewport — squashing the chips to half height under the list.
        flexShrink: 0,
        // The chip row scrolls; the page never does.
        '&::-webkit-scrollbar': { display: 'none' },
        scrollbarWidth: 'none',
      }}
    >
      {chips.map((chip) => (
        <Chip
          key={chip.key}
          data-testid={`notif-chip-${chip.key}`}
          label={`${chip.label} ${chip.count}`}
          onClick={() => onChange(chip.key)}
          color={value === chip.key ? 'primary' : 'default'}
          aria-pressed={value === chip.key}
          sx={{
            flex: '0 0 auto',
            height: 36,
            px: 0.75,
            bgcolor: value === chip.key ? undefined : 'background.paper',
            transition: 'background-color 160ms ease, color 160ms ease',
          }}
        />
      ))}
    </Stack>
  );
}
