import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, DialogActions, DialogContent, MenuItem, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { makeOrderItemIssueSchema } from '@duncit/forms/schemas';
import {
  ORDER_ITEM_ISSUE_DESCRIPTION_MAX,
  ORDER_ITEM_ISSUE_DESCRIPTION_MIN,
  ORDER_ITEM_ISSUE_KEYS,
  ORDER_ITEM_ISSUE_PHOTOS_MAX,
  ORDER_ITEM_ISSUE_TYPES,
  orderItemIssueDefaults,
} from '@duncit/utils';
import RhfTextField from '../components/RhfTextField';
import AttachmentsField from '../support-form/AttachmentsField';
import { DIALOG_ACTIONS_SX, DIALOG_PILL_SX } from '../../components/dialog-styles';
import { useTranslation } from '../../i18n/useTranslation';
import type { OrderItemIssueFormProps } from './order-item-issue.types';

/**
 * "Report a problem" (RHF + Zod + MUI): what is wrong, in words, with photos.
 * Rendered inside ItemIssueDialog, which owns the mutation. Native twin:
 * components/order-detail/ItemIssueSheet.
 */
export default function OrderItemIssueForm({
  itemLine,
  busy,
  errorMessage,
  onCancel,
  onSubmit,
}: Readonly<OrderItemIssueFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeOrderItemIssueSchema(t), [t]);
  const { control, handleSubmit } = useForm({
    defaultValues: orderItemIssueDefaults,
    resolver: zodResolver(schema),
    mode: 'onTouched',
  });

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="item-issue-form">
      <DialogContent dividers>
        <Stack spacing={1.5}>
          <Typography variant="body2" sx={{ color: 'text.secondary', wordBreak: 'break-word' }}>
            {itemLine}
          </Typography>
          <Alert severity="warning">{t('mweb.itemIssue.keepWarning')}</Alert>
          <RhfTextField control={control} name="issue_type" select required label={t('mweb.itemIssue.typeLabel')}>
            {ORDER_ITEM_ISSUE_TYPES.map((type) => (
              <MenuItem key={type} value={type} data-testid={`item-issue-type-${type}`}>
                {t(ORDER_ITEM_ISSUE_KEYS[type])}
              </MenuItem>
            ))}
          </RhfTextField>
          <RhfTextField
            control={control}
            name="description"
            required
            multiline
            minRows={4}
            label={t('mweb.itemIssue.descriptionLabel')}
            hint={t('mweb.itemIssue.descriptionHint', {
              vars: { min: ORDER_ITEM_ISSUE_DESCRIPTION_MIN, max: ORDER_ITEM_ISSUE_DESCRIPTION_MAX },
            })}
          />
          <Controller
            control={control}
            name="photos"
            render={({ field, fieldState }) => (
              <Stack spacing={0.5}>
                <AttachmentsField
                  attachments={field.value}
                  setAttachments={field.onChange}
                  folder="/support/tickets"
                  accept="image/*"
                  checkFile={(file) => (file.type.startsWith('image/') ? null : t('mweb.itemIssue.imageOnly'))}
                  labels={{
                    caption: t('mweb.itemIssue.photosCaption', {
                      vars: { count: field.value.length, max: ORDER_ITEM_ISSUE_PHOTOS_MAX },
                    }),
                    add: t('mweb.itemIssue.addPhoto'),
                  }}
                />
                {fieldState.error ? (
                  <Typography variant="caption" color="error" role="alert" data-testid="item-issue-photos-error">
                    {fieldState.error.message}
                  </Typography>
                ) : (
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('mweb.itemIssue.photosHint')}
                  </Typography>
                )}
              </Stack>
            )}
          />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('mweb.itemIssue.notReturn')}
          </Typography>
          {errorMessage && (
            <Alert severity="error" data-testid="item-issue-error">
              {errorMessage}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={DIALOG_ACTIONS_SX}>
        <DuncitButton variant="outlined" onClick={onCancel} disabled={busy} sx={DIALOG_PILL_SX} data-testid="item-issue-cancel">
          {t('mweb.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" disabled={busy} sx={DIALOG_PILL_SX} data-testid="item-issue-submit">
          {busy ? t('mweb.itemIssue.submitting') : t('mweb.itemIssue.submit')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
