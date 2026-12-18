import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Checkbox, FormControl, FormControlLabel, FormHelperText, FormLabel, Radio, RadioGroup, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import type { PosDish } from '../../pos.types';
import { useVenueSmartCopy } from '../../shared/copy';
import FormButtons from '../../shared/FormButtons';
import { showPaise } from '../../shared/money';
import { dishPickDefaults, LINE_NOTE_MAX, makeDishPickSchema, pickPrice, togglePick, type DishPickValues } from './dish-pick.types';

interface Props {
  dish: PosDish;
  symbol: string;
  onSubmit: (values: DishPickValues) => Promise<void>;
  onCancel: () => void;
}

const priced = (name: string, paise: number, symbol: string) => (paise > 0 ? `${name} · ${showPaise(paise, symbol)}` : name);

/** Size, choices and a note for one dish; the button shows what one costs. */
export default function DishPickForm({ dish, symbol, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const schema = useMemo(() => makeDishPickSchema(t, dish), [t, dish]);
  const { control, handleSubmit, formState } = useForm<DishPickValues>({ resolver: zodResolver(schema), defaultValues: dishPickDefaults(dish) });
  const [size, picks] = useWatch({ control, name: ['size', 'picks'] });
  const price = pickPrice(dish, { size, picks });

  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="dish-pick-form">
      {dish.sizes.length > 0 ? (
        <Controller
          control={control}
          name="size"
          render={({ field }) => (
            <FormControl component="fieldset">
              <FormLabel component="legend">{t('venueSmartWebPos.menu.size')}</FormLabel>
              <RadioGroup name={field.name} value={field.value} onChange={(_, value) => field.onChange(value)}>
                {dish.sizes.map((each) => (
                  <FormControlLabel key={each.name} value={each.name} control={<Radio />} label={priced(each.name, each.price_paise, symbol)} />
                ))}
              </RadioGroup>
            </FormControl>
          )}
        />
      ) : null}
      {dish.modifier_groups.map((group, index) => (
        <Controller
          key={group.name}
          control={control}
          name={`picks.${index}`}
          render={({ field, fieldState }) => {
            const chosen = field.value ?? [];
            const toggle = (option: string) => field.onChange(togglePick(group.choose, chosen, option));
            const how = t(group.choose === 'ONE' ? 'venueSmartWebPos.menu.chooseOne' : 'venueSmartWebPos.menu.chooseMany');
            return (
              <FormControl component="fieldset" error={Boolean(fieldState.error)}>
                <FormLabel component="legend">{`${group.name} · ${group.required ? t('venueSmartWebPos.menu.required') : how}`}</FormLabel>
                {group.options.map((option) => (
                  <FormControlLabel
                    key={option.name}
                    control={group.choose === 'ONE' ? <Radio checked={chosen.includes(option.name)} /> : <Checkbox checked={chosen.includes(option.name)} />}
                    onChange={() => toggle(option.name)}
                    label={priced(option.name, option.price_paise, symbol)}
                  />
                ))}
                {fieldState.error ? <FormHelperText>{fieldState.error.message}</FormHelperText> : null}
              </FormControl>
            );
          }}
        />
      ))}
      <RhfTextField control={control} name="note" label={t('venueSmartWebPos.menu.note')} slotProps={{ htmlInput: { maxLength: LINE_NOTE_MAX } }} />
      <FormButtons
        submitLabel={t('venueSmartWebPos.menu.addToBill', { vars: { amount: showPaise(price, symbol) } })}
        busy={formState.isSubmitting}
        onCancel={onCancel}
        testId="dish-pick"
      />
    </Stack>
  );
}
