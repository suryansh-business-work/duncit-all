import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, MenuItem, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { parseApiError } from '@duncit/utils';

import { useStoreSession } from '../../../app/providers/SessionProvider';
import type { StoreMe } from '../../../graphql/account';
import type { StoreOrder } from '../../../graphql/orders';
import { forgetTickets, SUPPORT_TICKET, type StoreSupportTicketInput } from '../../../graphql/support';
import { firstFilled } from '../../../lib/text';
import { useStoreT } from '../../../i18n';
import { CATEGORY_LABEL_KEYS, CATEGORY_VALUES, makeSupportTicketSchema, type SupportTicketValues } from './support-ticket.types';

/** What the store already knows of the shopper and the order pre-filled; everything else starts blank. */
const initialValues = (me: StoreMe | null, order?: StoreOrder): SupportTicketValues => ({
  name: firstFilled(me?.full_name, [me?.first_name, me?.last_name].filter(Boolean).join(' '), order?.shipping_address?.name),
  email: me?.email ?? '',
  phone: order?.shipping_address?.phone ?? '',
  orderNo: order?.order_no ?? '',
  subject: '',
  category: order ? 'BOOKING' : 'GENERAL',
  message: '',
});

const toInput = (values: SupportTicketValues, orderKey?: string): StoreSupportTicketInput => ({
  name: values.name,
  email: values.email,
  phone: values.phone || null,
  subject: values.subject,
  category: values.category,
  message: values.message,
  order_no: values.orderNo || null,
  access_key: orderKey,
});

interface Sent {
  ticketNo: string;
  email: string;
}

interface SupportTicketFormProps {
  /** The order it is about, when raised from one: the number is then not asked for. */
  order?: StoreOrder;
  /** A guest's key to that order, so the ticket also shows on its page. */
  orderKey?: string;
}

/** Raise a support ticket from the store; the reply comes by email. */
export function SupportTicketForm({ order, orderKey }: Readonly<SupportTicketFormProps>) {
  const { t } = useStoreT();
  const { me } = useStoreSession();
  const [sent, setSent] = useState<Sent | null>(null);
  const [error, setError] = useState('');
  const schema = useMemo(() => makeSupportTicketSchema(t), [t]);
  const values = useMemo(() => initialValues(me, order), [me, order]);
  const [send] = useMutation(SUPPORT_TICKET, { update: forgetTickets });
  const { control, handleSubmit, formState } = useForm<SupportTicketValues>({
    resolver: zodResolver(schema),
    values,
  });
  const submit = handleSubmit(async (form) => {
    setError('');
    try {
      const { data } = await send({ variables: { input: toInput(form, orderKey) } });
      if (data) setSent({ ticketNo: data.storeCreateSupportTicket.ticket_no, email: form.email });
    } catch (err) {
      setError(parseApiError(err, t('ecommStore.contact.failed')));
    }
  });
  if (sent) {
    return (
      <Alert severity="success" role="status" data-testid="support-ticket-sent">
        {t('ecommStore.contact.sent', { vars: { ticketNo: sent.ticketNo, email: sent.email } })}
      </Alert>
    );
  }
  return (
    <Stack component="form" spacing={1.5} onSubmit={submit} noValidate data-testid="support-ticket-form">
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <RhfTextField control={control} name="name" label={t('ecommStore.contact.name')} autoComplete="name" required data-testid="support-ticket-name" />
        <RhfTextField control={control} name="email" type="email" label={t('ecommStore.contact.email')} autoComplete="email" required data-testid="support-ticket-email" />
        <RhfTextField
          control={control}
          name="phone"
          type="tel"
          label={t('ecommStore.contact.phone')}
          autoComplete="tel"
          slotProps={{ htmlInput: { inputMode: 'tel' } }}
          data-testid="support-ticket-phone"
        />
        {order ? null : (
          <RhfTextField control={control} name="orderNo" label={t('ecommStore.contact.orderNo')} autoComplete="off" data-testid="support-ticket-order-no" />
        )}
      </Box>
      <RhfTextField control={control} name="subject" label={t('ecommStore.contact.subject')} required data-testid="support-ticket-subject" />
      <RhfTextField control={control} name="category" select label={t('ecommStore.contact.category')} required data-testid="support-ticket-category">
        {CATEGORY_VALUES.map((value) => (
          <MenuItem key={value} value={value}>
            {t(CATEGORY_LABEL_KEYS[value])}
          </MenuItem>
        ))}
      </RhfTextField>
      <RhfTextField control={control} name="message" label={t('ecommStore.contact.message')} multiline minRows={4} required data-testid="support-ticket-message" />
      <Stack aria-live="assertive">
        {error ? (
          <Alert severity="error" data-testid="support-ticket-error">
            {error}
          </Alert>
        ) : null}
      </Stack>
      <DuncitButton type="submit" variant="contained" size="large" loading={formState.isSubmitting} sx={{ alignSelf: 'flex-start' }} data-testid="support-ticket-send">
        {t('ecommStore.contact.send')}
      </DuncitButton>
    </Stack>
  );
}
