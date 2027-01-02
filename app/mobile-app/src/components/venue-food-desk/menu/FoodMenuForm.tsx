import { useMemo, useState } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { foodMenuLimitsOf, makeFoodMenuSchema } from '@duncit/forms/schemas';
import {
  hiddenFoodErrorKey,
  hiddenFoodErrorMessage,
  isFoodMenuEditable,
  toFoodMenuSaveInput,
  type FoodFormPart,
  type FoodMenuConfig,
  type FoodMenuFormValues,
  type FoodMenuVenue,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useTranslation } from '@/hooks/useTranslation';
import { saveFoodMenu, saveFoodSetup } from '@/services/venue-food-menu';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';
import { FoodMenuDishes } from './FoodMenuDishes';
import { FoodSettingsFields } from './FoodSettingsFields';
import { foodMenuTextValues } from './foodMenuText';

interface Props {
  venue: FoodMenuVenue;
  config: FoodMenuConfig;
  /** The Food Menu draws the dishes, Food Settings the rest — or both, before approval. */
  part: FoodFormPart;
  /** The server's copy after a save. */
  onSaved: (venue: FoodMenuVenue) => void;
}

type Notice = { tone: 'ok' | 'error'; text: string } | null;

/**
 * A venue's food block on the app — the Tamagui twin of @duncit/venue-food's
 * editor, on the same rules (`makeFoodMenuSchema`) and the same mapping
 * (`toFoodMenuSaveInput`), saved through `updateApprovedVenue`, or through
 * `updateVenueSetup` before approval. The whole venue is checked on every
 * save, so a rule broken on the other screen is named here.
 */
export function FoodMenuForm({ venue, config, part, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { currency } = usePublicFinance();
  const schema = useMemo(
    () => makeFoodMenuSchema(t, { limits: foodMenuLimitsOf(config), editsAccount: true }),
    [t, config],
  );
  const { control, handleSubmit, reset, trigger } = useForm<FoodMenuFormValues>({
    resolver: formResolver<FoodMenuFormValues>(schema),
    defaultValues: foodMenuTextValues(venue),
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const savedGstin = venue.gstin ?? '';
  const approved = isFoodMenuEditable(venue);

  // A rule broken on the other screen's half stops the save: say where to fix it.
  const refused = (errors: FieldErrors<FoodMenuFormValues>) => {
    const message = hiddenFoodErrorMessage(errors, part);
    setNotice(
      message ? { tone: 'error', text: t(hiddenFoodErrorKey(part), { vars: { message } }) } : null,
    );
  };

  const submit = handleSubmit(async (values) => {
    setBusy(true);
    setNotice(null);
    try {
      const input = toFoodMenuSaveInput(values, { sendAccount: true, mode: 'owner', savedGstin });
      const saved = await (approved ? saveFoodMenu : saveFoodSetup)(venue.id, input);
      reset(foodMenuTextValues(saved));
      const savedKey =
        part === 'menu' ? 'venueFoodOwner.menu.saved' : 'venueFoodOwner.menu.settingsSaved';
      setNotice({ tone: 'ok', text: t(savedKey) });
      onSaved(saved);
    } catch (err) {
      // A refusal stays above the Save button; nothing typed is lost.
      setNotice({ tone: 'error', text: toErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  }, refused);

  const dishes = (
    <FoodMenuDishes control={control} trigger={trigger} config={config} currency={currency} />
  );

  const foot = (
    <>
      {notice ? (
        <Text
          role={notice.tone === 'ok' ? 'status' : 'alert'}
          testID="food-menu-notice"
          fontSize={13}
          color={notice.tone === 'ok' ? '$success' : '$danger'}
        >
          {notice.text}
        </Text>
      ) : null}
      <DuncitButton
        testID="food-menu-save"
        label={t('venueFoodOwner.common.save')}
        size="lg"
        fullWidth
        loading={busy}
        disabled={busy}
        onPress={() => fireAndForget(submit())}
      />
    </>
  );

  return (
    <YStack gap={16} testID="food-menu-form">
      {part === 'menu' ? (
        dishes
      ) : (
        <FoodSettingsFields
          control={control}
          config={config}
          venue={venue}
          dishes={part === 'all' ? dishes : null}
        />
      )}
      {/* Food Settings keeps its Save under the screen; the dishes keep theirs in place. */}
      {part === 'menu' ? foot : <PinnedActions>{foot}</PinnedActions>}
    </YStack>
  );
}
