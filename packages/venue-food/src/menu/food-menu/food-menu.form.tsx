import { useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { foodMenuLimitsOf, makeFoodMenuSchema } from '@duncit/forms/schemas';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { foodMenuToValues, hiddenFoodErrorKey, hiddenFoodErrorMessage, isFoodMenuEditable, parseApiError, toFoodMenuSaveInput } from '@duncit/utils';
import { UPDATE_VENUE_FOOD_MENU, UPDATE_VENUE_FOOD_SETUP } from '../../documents';
import FoodGstinField from '../fields/FoodGstinField';
import { sendsFoodAccount } from '../fields/FoodOrderingFields';
import VenueFoodFields from '../fields/VenueFoodFields';
import type { FoodMenuFormProps, FoodMenuFormValues } from './food-menu.types';

/**
 * A venue's food menu, QR ordering and invoice GST number — saved through
 * `updateApprovedVenue`, which names only the food fields (and the GST number),
 * so nothing else on the venue moves. Before approval the same fields go through
 * `updateVenueSetup`, and the GST number is given with the documents. A refusal stays above the fields, so
 * nothing typed is lost; a save re-opens the form on the server's copy, so a
 * new dish carries the id it was given.
 */
export default function FoodMenuForm({
  venue,
  config,
  mode,
  account,
  upload,
  idPrefix,
  part = 'all',
  sectionRows,
  onSaved,
}: Readonly<FoodMenuFormProps>) {
  const { t } = useTranslation();
  const [apiError, setApiError] = useState<string | null>(null);
  const editsAccount = sendsFoodAccount(account);
  const schema = useMemo(
    () => makeFoodMenuSchema(t, { limits: foodMenuLimitsOf(config), editsAccount }),
    [t, config, editsAccount],
  );
  const { control, handleSubmit, reset } = useForm<FoodMenuFormValues>({
    resolver: zodResolver(schema),
    defaultValues: foodMenuToValues(venue),
    mode: 'onBlur',
  });
  const [saveApproved, approvedState] = useMutation(UPDATE_VENUE_FOOD_MENU);
  const [saveSetup, setupState] = useMutation(UPDATE_VENUE_FOOD_SETUP);
  const loading = approvedState.loading || setupState.loading;
  const approved = isFoodMenuEditable(venue);
  const savedGstin = venue.gstin ?? '';

  const submit = async (values: FoodMenuFormValues) => {
    setApiError(null);
    try {
      const input = toFoodMenuSaveInput(values, { sendAccount: editsAccount, mode, savedGstin });
      const variables = { venue_id: venue.id, input };
      const saved = approved
        ? (await saveApproved({ variables })).data?.updateApprovedVenue
        : (await saveSetup({ variables })).data?.updateVenueSetup;
      if (!saved) return;
      reset(foodMenuToValues(saved));
      notifySuccess(t(part === 'settings' || !approved ? 'venueFoodOwner.menu.settingsSaved' : 'venueFoodOwner.menu.saved'));
      onSaved?.(saved);
    } catch (error) {
      setApiError(parseApiError(error));
    }
  };

  // A rule broken on the other page's half stops the save — say where to fix it.
  const refused = (errors: FieldErrors<FoodMenuFormValues>) => {
    const message = hiddenFoodErrorMessage(errors, part);
    setApiError(message && t(hiddenFoodErrorKey(part), { vars: { message } }));
  };

  const save = (
    <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
      <DuncitButton type="submit" variant="contained" loading={loading} data-testid={`${idPrefix}-save`}>
        {t('venueFoodOwner.common.save')}
      </DuncitButton>
    </Stack>
  );

  return (
    <Stack spacing={2.5} component="form" onSubmit={handleSubmit(submit, refused)} noValidate data-testid={`${idPrefix}-form`}>
      {apiError && (
        <Alert severity="error" data-testid={`${idPrefix}-error`}>
          {apiError}
        </Alert>
      )}
      <VenueFoodFields
        control={control}
        config={config}
        account={account}
        upload={upload}
        idPrefix={idPrefix}
        venueName={venue.venue_name}
        hasSavedTables={(venue.food_tables ?? []).length > 0}
        part={part}
        sectionRows={sectionRows}
        gstin={
          approved || savedGstin ? (
            <FoodGstinField control={control} name="gstin" savedGstin={savedGstin} mode={mode} idPrefix={idPrefix} />
          ) : (
            <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid={`${idPrefix}-food-gstin-documents`}>
              {t('partners.registerVenuePage.foodGstinInDocuments')}
            </Typography>
          )
        }
      />
      {/* Food Settings can keep its Save on the host's pinned bar; the dishes keep theirs in place. */}
      {part === 'menu' ? save : <PinnedAction testId={`${idPrefix}-save-bar`}>{save}</PinnedAction>}
    </Stack>
  );
}
