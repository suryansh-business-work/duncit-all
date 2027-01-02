import { Chip, Stack, Typography } from '@mui/material';
import type { CategoryOption } from './queries';

interface Props {
  /** The level's id: the group carries it, each chip `<testId>-option-<categoryId>`. */
  testId: string;
  label: string;
  options: CategoryOption[];
  value: string;
  disabledIds: ReadonlySet<string>;
  onPick: (id: string) => void;
}

/**
 * One taxonomy level as pills: soft when idle, filled when picked. A level with
 * nothing to choose from is not drawn. Native twin: CategoryPhase's chip groups.
 */
export function CategoryChips({ testId, label, options, value, disabledIds, onPick }: Readonly<Props>) {
  if (options.length === 0) return null;
  return (
    <Stack spacing={1} data-testid={testId}>
      <Typography variant="subtitle2" component="span">
        {label}
      </Typography>
      <Stack direction="row" role="radiogroup" aria-label={label} sx={{ flexWrap: 'wrap', gap: 1 }}>
        {options.map((option) => {
          const selected = value === option.id;
          return (
            <Chip
              key={option.id}
              role="radio"
              aria-checked={selected}
              label={option.name}
              color={selected ? 'primary' : 'default'}
              disabled={disabledIds.has(option.id)}
              onClick={() => onPick(option.id)}
              data-testid={`${testId}-option-${option.id}`}
              sx={{
                height: 44,
                borderRadius: '999px',
                fontWeight: 600,
                ...(selected ? null : { bgcolor: 'var(--duncit-soft, transparent)' }),
              }}
            />
          );
        })}
      </Stack>
    </Stack>
  );
}
