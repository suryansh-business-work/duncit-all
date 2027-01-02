import { useMemo } from 'react';
import {
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormSetValue,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { FormTextField } from '@/components/FormTextField';
import { VenueFoodModifierChoice } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { unitPaise, type NewCartLine } from './cart';
import { ChoiceChips } from './ChoiceChips';
import {
  dishDefaults,
  dishSchema,
  NOTE_MAX,
  picksAt,
  toCartLine,
  togglePick,
  type DishValues,
  type MenuDish,
} from './dishForm';
import { money } from './money';
import { ErrorLine, SectionTitle } from './PosBits';
import { QtyStepper } from './QtyStepper';

interface OptionsProps {
  dish: MenuDish;
  control: Control<DishValues>;
  setValue: UseFormSetValue<DishValues>;
  errors: FieldErrors<DishValues>;
}

/** The size and each modifier group, as big chips. */
function DishOptions({ dish, control, setValue, errors }: Readonly<OptionsProps>) {
  const { t } = useTranslation();
  const size = useWatch({ control, name: 'size' });
  const picks = useWatch({ control, name: 'picks' });
  return (
    <YStack gap={16}>
      {dish.sizes.length > 0 ? (
        <YStack gap={8}>
          <SectionTitle>{t('venueSmartPos.dish.size')}</SectionTitle>
          <ChoiceChips
            testID="pos-dish-size"
            label={t('venueSmartPos.dish.size')}
            choices={dish.sizes.map((item) => ({
              value: item.name,
              label: `${item.name} · ${money(item.price_paise)}`,
            }))}
            picked={[size]}
            onPick={(name) => setValue('size', name, { shouldValidate: true })}
          />
        </YStack>
      ) : null}
      {dish.modifier_groups.map((group, index) => (
        <YStack key={group.name} gap={8}>
          <SectionTitle>
            {group.required
              ? t('venueSmartPos.dish.requiredGroup', { vars: { group: group.name } })
              : group.name}
          </SectionTitle>
          <ChoiceChips
            testID={`pos-dish-group-${index}`}
            label={group.name}
            multiple={group.choose === VenueFoodModifierChoice.Many}
            choices={group.options.map((option) => ({
              value: option.name,
              label:
                option.price_paise > 0
                  ? `${option.name} +${money(option.price_paise)}`
                  : option.name,
            }))}
            picked={picksAt(picks, index)}
            onPick={(name) =>
              setValue(
                'picks',
                picks.map((current, at) =>
                  at === index ? togglePick(group, current, name) : current,
                ),
                { shouldValidate: true },
              )
            }
          />
          <ErrorLine
            testID={`pos-dish-group-${index}-error`}
            message={errors.picks?.[index]?.message}
          />
        </YStack>
      ))}
    </YStack>
  );
}

interface DialogProps {
  dish: MenuDish;
  onClose: () => void;
  onAdd: (line: NewCartLine) => void;
}

function DishDialog({ dish, onClose, onAdd }: Readonly<DialogProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => dishSchema(t, dish), [t, dish]);
  const { control, handleSubmit, setValue, formState } = useForm<DishValues>({
    resolver: zodResolver(schema),
    defaultValues: dishDefaults(dish),
  });
  const [size, picks, qty] = useWatch({ control, name: ['size', 'picks', 'qty'] });
  const submit = handleSubmit((picked) => {
    onAdd(toCartLine(dish, picked));
    onClose();
  });
  const line = toCartLine(dish, { size, picks, note: '', qty });
  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="pos-dish"
      title={dish.name}
      subtitle={money(dish.price_paise)}
      closeLabel={t('venueSmartPos.common.close')}
      footer={
        <DuncitButton
          testID="pos-dish-add"
          label={t('venueSmartPos.dish.add', { vars: { price: money(unitPaise(line) * qty) } })}
          size="lg"
          fullWidth
          onPress={() => fireAndForget(submit())}
        />
      }
    >
      <YStack gap={16}>
        <DishOptions dish={dish} control={control} setValue={setValue} errors={formState.errors} />
        <FormTextField
          control={control}
          name="note"
          label={t('venueSmartPos.dish.note')}
          hint={t('venueSmartPos.dish.noteHint')}
          maxLength={NOTE_MAX}
        />
        <YStack gap={8}>
          <SectionTitle>{t('venueSmartPos.dish.qty')}</SectionTitle>
          <QtyStepper
            testID="pos-dish-qty"
            spread
            name={dish.name}
            min={1}
            value={qty}
            onChange={(next) => setValue('qty', next)}
          />
        </YStack>
      </YStack>
    </DuncitDialog>
  );
}

/** Customise one dish: size, choices, a note for the kitchen and how many, then Add. Closed while no dish is picked. */
export function DishSheet({
  dish,
  onClose,
  onAdd,
}: Readonly<{ dish: MenuDish | null } & Omit<DialogProps, 'dish'>>) {
  if (!dish) return null;
  return <DishDialog key={dish.id} dish={dish} onClose={onClose} onAdd={onAdd} />;
}
