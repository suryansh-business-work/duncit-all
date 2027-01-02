import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { makeOrderItemIssueSchema } from '@duncit/forms/schemas';
import {
  ORDER_ITEM_ISSUE_DESCRIPTION_MAX,
  ORDER_ITEM_ISSUE_DESCRIPTION_MIN,
  ORDER_ITEM_ISSUE_PHOTOS_MAX,
  orderItemIssueDefaults,
  parseApiError,
  toOrderItemTicketInput,
  type OrderItemIssueFormValues,
  type ReportableLine,
} from '@duncit/utils';

import { DuncitDialog } from '@/components/DuncitDialog';
import { ConfirmFooter } from '@/components/DuncitDialog/ConfirmFooter';
import { FormTextField } from '@/components/FormTextField';
import { TicketAttachments } from '@/components/support/TicketAttachments';
import { WarningBanner } from '@/components/WarningBanner';
import type { OrderItemIssueType } from '@/generated/graphql/graphql';
import { CreateOrderItemTicketDocument } from '@/graphql/item-issue';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { formResolver } from '@/utils/form-resolver';
import { ItemIssueTypeList } from './ItemIssueTypeList';

interface Props {
  orderId: string;
  orderNo: string;
  /** The line being reported; the sheet is mounted only while there is one. */
  line: ReportableLine;
  onClose: () => void;
  /** The ticket was raised — the section reloads and opens it. */
  onSent: (ticketId: string) => void;
}

/**
 * "Report a problem" (RHF + Zod + Tamagui): what is wrong, in words, with
 * photos. mWeb twin: ItemIssueDialog + forms/order-item-issue.
 */
export function ItemIssueSheet({ orderId, orderNo, line, onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const schema = useMemo(() => makeOrderItemIssueSchema(t), [t]);
  const { control, handleSubmit } = useForm<OrderItemIssueFormValues>({
    resolver: formResolver<OrderItemIssueFormValues>(schema),
    defaultValues: orderItemIssueDefaults,
    mode: 'onTouched',
  });

  const submit = handleSubmit(async (values) => {
    setBusy(true);
    setError('');
    try {
      const input = toOrderItemTicketInput(orderId, line, values);
      const data = await graphqlRequest(
        CreateOrderItemTicketDocument,
        { input: { ...input, issue_type: values.issue_type as OrderItemIssueType } },
        { auth: true },
      );
      onSent(data.createOrderItemTicket.id);
    } catch (e) {
      setError(parseApiError(e, t('mweb.itemIssue.submitFailed')));
    } finally {
      setBusy(false);
    }
  });

  const name = line.variant_label ? `${line.name} — ${line.variant_label}` : line.name;

  return (
    <DuncitDialog
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      testID="item-issue-dialog"
      title={t('mweb.itemIssue.title')}
      subtitle={t('mweb.itemIssue.itemLine', { vars: { name, orderNo } })}
      closeLabel={t('mweb.common.cancel')}
      dismissOnBackdrop={!busy}
      footer={
        <ConfirmFooter
          cancelLabel={t('mweb.common.cancel')}
          confirmLabel={t('mweb.itemIssue.submit')}
          confirmText={busy ? t('mweb.itemIssue.submitting') : undefined}
          busy={busy}
          destructive={false}
          cancelTestID="item-issue-cancel"
          confirmTestID="item-issue-submit"
          onCancel={onClose}
          onConfirm={() => {
            submit().catch(() => undefined);
          }}
        />
      }
    >
      <YStack gap={12} testID="item-issue-form">
        <WarningBanner text={t('mweb.itemIssue.keepWarning')} testID="item-issue-warning" />
        <Controller
          control={control}
          name="issue_type"
          render={({ field, fieldState }) => (
            <ItemIssueTypeList
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <FormTextField
          control={control}
          name="description"
          label={t('mweb.itemIssue.descriptionLabel')}
          required
          multiline
          numberOfLines={4}
          hint={t('mweb.itemIssue.descriptionHint', {
            vars: {
              min: ORDER_ITEM_ISSUE_DESCRIPTION_MIN,
              max: ORDER_ITEM_ISSUE_DESCRIPTION_MAX,
            },
          })}
        />
        <Controller
          control={control}
          name="photos"
          render={({ field, fieldState }) => (
            <YStack gap={4}>
              <TicketAttachments
                attachments={field.value}
                onChange={field.onChange}
                folder="/support/tickets"
                filter={{
                  types: ['image/*'],
                  accepts: (mimeType) => mimeType.startsWith('image/'),
                  refusal: t('mweb.itemIssue.imageOnly'),
                }}
                labels={{
                  caption: t('mweb.itemIssue.photosCaption', {
                    vars: { count: field.value.length, max: ORDER_ITEM_ISSUE_PHOTOS_MAX },
                  }),
                  add: t('mweb.itemIssue.addPhoto'),
                }}
              />
              {fieldState.error ? (
                <Text testID="item-issue-photos-error" role="alert" fontSize={12} color="$danger">
                  {fieldState.error.message}
                </Text>
              ) : (
                <Text fontSize={12} color="$muted">
                  {t('mweb.itemIssue.photosHint')}
                </Text>
              )}
            </YStack>
          )}
        />
        <Text fontSize={12} color="$muted">
          {t('mweb.itemIssue.notReturn')}
        </Text>
        {error ? (
          <Text testID="item-issue-error" role="alert" fontSize={12} color="$danger">
            {error}
          </Text>
        ) : null}
      </YStack>
    </DuncitDialog>
  );
}
