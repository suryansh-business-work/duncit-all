import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Autocomplete, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { coinCount } from '../../duncit-coin/queries';
import CandidatePicker from './CandidatePicker';
import GroupPicker from './GroupPicker';
import {
  BLANK_ADD_MEMBERS,
  makeAddMembersSchema,
  toAddMembersInput,
  type AddMembersFormProps,
  type AddMembersValues,
} from './add-members.types';

const TITLE_ID = 'add-members-title';

/** Give a campaign to more hosts and venues: whole groups, Marketing's saved lists, or people by name. */
export default function AddMembersForm({
  open,
  offerId,
  messagesNow,
  groups,
  busy,
  errorMessage,
  onCancel,
  onSubmit,
}: Readonly<AddMembersFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeAddMembersSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<AddMembersValues>({
    defaultValues: BLANK_ADD_MEMBERS,
    resolver: zodResolver(schema),
  });

  // Every opening starts clean — nobody picked last time is added again by accident.
  useEffect(() => {
    if (open) reset(BLANK_ADD_MEMBERS);
  }, [open, reset]);

  return (
    <Dialog open={open} onClose={busy ? undefined : onCancel} aria-labelledby={TITLE_ID} fullWidth maxWidth="sm">
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(toAddMembersInput(values)))} data-testid="add-members-form">
        <DialogTitle id={TITLE_ID}>{t('loyalty.commissionOffers.addTitle')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Alert severity={messagesNow ? 'warning' : 'info'}>
              {messagesNow ? t('loyalty.commissionOffers.addMessagesNow') : t('loyalty.commissionOffers.addMessagesLater')}
            </Alert>
            {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
            <Controller
              control={control}
              name="groups"
              render={({ field, fieldState }) => (
                <GroupPicker groups={groups.groups} value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
              )}
            />
            <Controller
              control={control}
              name="lists"
              render={({ field }) => (
                <Autocomplete
                  multiple
                  options={groups.audience_lists}
                  value={field.value}
                  onChange={(_e, next) => field.onChange(next)}
                  getOptionLabel={(list) =>
                    t('loyalty.commissionOffers.groupWithCount', { vars: { group: list.name, count: coinCount(list.count) } })
                  }
                  isOptionEqualToValue={(a, b) => a.id === b.id}
                  noOptionsText={t('loyalty.commissionOffers.noLists')}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      size="small"
                      label={t('loyalty.commissionOffers.listsLabel')}
                      helperText={t('loyalty.commissionOffers.listsHint')}
                    />
                  )}
                />
              )}
            />
            <Controller
              control={control}
              name="hosts"
              render={({ field }) => (
                <CandidatePicker
                  kind="HOST"
                  offerId={offerId}
                  value={field.value}
                  onChange={field.onChange}
                  label={t('loyalty.commissionOffers.hostsLabel')}
                  helperText={t('loyalty.commissionOffers.hostsHint')}
                />
              )}
            />
            <Controller
              control={control}
              name="venues"
              render={({ field }) => (
                <CandidatePicker
                  kind="VENUE"
                  offerId={offerId}
                  value={field.value}
                  onChange={field.onChange}
                  label={t('loyalty.commissionOffers.venuesLabel')}
                  helperText={t('loyalty.commissionOffers.venuesHint')}
                />
              )}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('loyalty.commissionOffers.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={busy} data-testid="add-members-confirm">
            {t('loyalty.commissionOffers.addConfirm')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
