import { useMemo, useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { makeRentalItemsSchema } from '@duncit/forms/schemas';
import {
  emptyRentalItem,
  rentalItemsToValues,
  type RentalItemsConfig,
  type RentalItemsValues,
  type RentalsVenue,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { RichTextField } from '@/components/RichTextField';
import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

import { RentalItemCard } from './RentalItemCard';
import { RentalItemSheet } from './RentalItemSheet';

interface Props {
  venue: RentalsVenue;
  config: RentalItemsConfig;
  onSave: (values: RentalItemsValues) => Promise<void>;
}

type Notice = { tone: 'ok' | 'error'; text: string } | null;

/** The form holds numbers as typed text; the shared rules coerce them back. */
const textValues = (venue: RentalsVenue): RentalItemsValues => {
  const values = rentalItemsToValues(venue);
  return {
    ...values,
    items: values.items.map((item) => ({
      ...item,
      rate: String(item.rate),
      deposit: String(item.deposit),
      stock: String(item.stock),
      per_guest_limit: String(item.per_guest_limit),
    })),
  };
};

/**
 * The venue's rented items on the app — the Tamagui twin of
 * @duncit/venue-rentals' editor, on the same rules (`makeRentalItemsSchema`)
 * and mapping, saved through `updateApprovedVenue`.
 */
export function RentalItemsForm({ venue, config, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeRentalItemsSchema(t, config), [t, config]);
  const { control, handleSubmit, reset, trigger } = useForm<RentalItemsValues>({
    resolver: formResolver<RentalItemsValues>(schema),
    defaultValues: textValues(venue),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const [editing, setEditing] = useState<{ index: number; isNew: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const submit = handleSubmit(async (values) => {
    setBusy(true);
    setNotice(null);
    try {
      await onSave(values);
      reset(values);
      setNotice({ tone: 'ok', text: t('venueRentals.items.saved') });
    } catch (err) {
      // A refusal stays above the Save button; nothing typed is lost.
      setNotice({ tone: 'error', text: toErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  });

  return (
    <YStack gap={spacing.lg} testID="rental-items-form">
      <Text fontSize={13} color="$muted">
        {t('venueRentals.items.subtitle')}
      </Text>
      <Controller
        control={control}
        name="offers_rentals"
        render={({ field }) => (
          <ToggleRow
            testID="rental-items-offers"
            label={t('venueRentals.items.offers')}
            hint={t('venueRentals.items.offersHint')}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="rental_terms_html"
        render={({ field, fieldState }) => (
          <RichTextField
            testID="rental-items-terms"
            label={t('venueRentals.items.terms')}
            hint={t('venueRentals.items.termsHint')}
            error={fieldState.error?.message}
            value={field.value}
            onChange={field.onChange}
            imageFolder="/venues"
          />
        )}
      />
      {fields.length === 0 ? (
        <Text role="status" fontSize={13} color="$muted" testID="rental-items-empty">
          {t('venueRentals.items.empty')}
        </Text>
      ) : null}
      {fields.map((row, index) => (
        <RentalItemCard
          key={row.id}
          control={control}
          index={index}
          config={config}
          onEdit={() => setEditing({ index, isNew: false })}
          onRemove={() => remove(index)}
        />
      ))}
      <DuncitButton
        testID="rental-items-add"
        label={t('venueRentals.items.add')}
        variant="outline"
        disabled={fields.length >= config.rental_item_limit}
        onPress={() => {
          append(emptyRentalItem());
          setEditing({ index: fields.length, isNew: true });
        }}
      />
      {notice ? (
        <Text
          role={notice.tone === 'error' ? 'alert' : 'status'}
          fontSize={12.5}
          color={notice.tone === 'error' ? '$danger' : '$accent'}
        >
          {notice.text}
        </Text>
      ) : null}
      <DuncitButton
        testID="rental-items-save"
        label={t('venueRentals.items.save')}
        loading={busy}
        onPress={() => fireAndForget(submit())}
      />
      <RentalItemSheet
        control={control}
        trigger={trigger}
        index={editing?.index ?? null}
        config={config}
        isNew={editing?.isNew ?? false}
        onClose={(discard) => {
          if (discard && editing) remove(editing.index);
          setEditing(null);
        }}
      />
    </YStack>
  );
}
