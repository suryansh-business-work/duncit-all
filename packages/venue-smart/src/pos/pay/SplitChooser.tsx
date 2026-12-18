import { Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { posFirstShare } from '@duncit/venue-food/pos';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';
import type { Split, SplitBy } from './useSplit';

interface Props {
  split: Split;
  duePaise: number;
  symbol: string;
}

/** This guest's items, each with a checkbox; one another payment covers says so and stays unpicked. */
function ItemPicker({ split, symbol }: Readonly<Omit<Props, 'duePaise'>>) {
  const { t } = useVenueSmartCopy();
  return (
    <FormControl component="fieldset" variant="standard" data-testid="pay-items">
      <FormLabel component="legend">{t('venueSmartPos.pay.items')}</FormLabel>
      <FormGroup>
        {split.items.map(({ line, taken }) => {
          const side = taken ? t('venueSmartPos.pay.itemTaken') : showPaise(line.line_paise, symbol);
          return (
            <FormControlLabel
              key={line.id}
              disabled={taken}
              control={<Checkbox checked={split.picked.includes(line.id)} onChange={() => split.toggle(line.id)} />}
              label={`${line.qty} × ${line.name} · ${side}`}
            />
          );
        })}
      </FormGroup>
      {split.picked.length === 0 ? <FormHelperText>{t('venueSmartPos.pay.pickItem')}</FormHelperText> : null}
    </FormControl>
  );
}

/** Split the bill: all at once, an equal share, or the items this guest had (any other amount is typed below). */
export default function SplitChooser({ split, duePaise, symbol }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const choices: { value: SplitBy; label: string }[] = [
    { value: 'all', label: t('venueSmartPos.pay.all') },
    ...split.shares.map((count) => ({
      value: `${count}` as const,
      label: t('venueSmartPos.pay.share', { vars: { count, amount: showPaise(posFirstShare(duePaise, count), symbol) } }),
    })),
  ];
  if (split.byItem) choices.push({ value: 'items', label: t('venueSmartPos.pay.byItem') });
  return (
    <Stack spacing={1}>
      <Typography variant="body2" id="pay-split-label">
        {t('venueSmartPos.pay.split')}
      </Typography>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={split.by}
        onChange={(_, next: SplitBy | null) => {
          if (next) split.setBy(next);
        }}
        aria-labelledby="pay-split-label"
        sx={{ flexWrap: 'wrap' }}
      >
        {choices.map((choice) => (
          <ToggleButton key={choice.value} value={choice.value} data-testid={`pay-split-${choice.value}`}>
            {choice.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {split.by === 'items' ? <ItemPicker split={split} symbol={symbol} /> : null}
    </Stack>
  );
}
