import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, MenuItem, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { CaptchaField, useCaptcha } from '@duncit/captcha/mui';
import { RhfTextField } from '@duncit/forms';
import { captchaCopy } from '@duncit/i18n';
import { parseApiError } from '@duncit/utils';

import { useStoreSession } from '../../../app/providers/SessionProvider';
import { GRAPHQL_URL } from '../../../config/env';
import type { StoreMe } from '../../../graphql/account';
import { MY_COMPLAINTS, SUBMIT_COMPLAINT, type StoreComplaintInput } from '../../../graphql/legal';
import { useStoreT } from '../../../i18n';
import { firstFilled } from '../../../lib/text';
import { COMPLAINT_CATEGORIES, COMPLAINT_CATEGORY_KEYS } from '../complaintLabels';
import { makeComplaintSchema, type ComplaintValues } from './complaint.types';

const initialValues = (me: StoreMe | null, orderNo: string): ComplaintValues => ({
  category: 'DELIVERY',
  orderNo,
  name: firstFilled(me?.full_name, [me?.first_name, me?.last_name].filter(Boolean).join(' ')),
  email: me?.email ?? '',
  phone: me?.phone_number ?? '',
  subject: '',
  description: '',
  captcha: '',
});

const toInput = ({ orderNo, captcha: _answer, ...form }: ComplaintValues): StoreComplaintInput => ({ ...form, order_no: orderNo || null });

/** Complain to the pet store. `?order=` fills in the order it is about. */
export function ComplaintForm() {
  const { t } = useStoreT();
  const { me, signedIn } = useStoreSession();
  const [params] = useSearchParams();
  const orderNo = params.get('order') ?? '';
  const [sent, setSent] = useState<{ number: string; email: string } | null>(null);
  const [error, setError] = useState('');
  const schema = useMemo(() => makeComplaintSchema(t, !signedIn), [t, signedIn]);
  const values = useMemo(() => initialValues(me, orderNo), [me, orderNo]);
  const captcha = useCaptcha(GRAPHQL_URL);
  const [send] = useMutation(SUBMIT_COMPLAINT, { refetchQueries: signedIn ? [MY_COMPLAINTS] : [] });
  const { control, handleSubmit, formState } = useForm<ComplaintValues>({
    resolver: zodResolver(schema),
    values,
    resetOptions: { keepDirtyValues: true },
  });
  const submit = handleSubmit(async (form) => {
    setError('');
    const check = signedIn ? {} : { captcha_token: captcha.token, captcha_answer: form.captcha };
    try {
      const { data } = await send({ variables: { input: { ...toInput(form), ...check } } });
      if (data) setSent({ number: data.storeSubmitGrievance.grievance_no, email: form.email });
    } catch (err) {
      setError(parseApiError(err, t('ecommStore.complaint.failed')));
      // A used code is a spent code.
      if (!signedIn) captcha.reload();
    }
  });
  if (sent) {
    return (
      <Alert severity="success" role="status" data-testid="complaint-sent">
        {t('ecommStore.complaint.sent', { vars: sent })}
      </Alert>
    );
  }
  return (
    <Stack component="form" spacing={1.5} onSubmit={submit} noValidate data-testid="complaint-form">
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <RhfTextField control={control} name="category" select label={t('ecommStore.contact.category')} required>
          {COMPLAINT_CATEGORIES.map((value) => (
            <MenuItem key={value} value={value}>
              {t(COMPLAINT_CATEGORY_KEYS[value])}
            </MenuItem>
          ))}
        </RhfTextField>
        <RhfTextField control={control} name="orderNo" label={t('ecommStore.contact.orderNo')} autoComplete="off" />
        <RhfTextField control={control} name="name" label={t('ecommStore.contact.name')} autoComplete="name" required />
        <RhfTextField control={control} name="email" type="email" label={t('ecommStore.contact.email')} autoComplete="email" required />
        <RhfTextField control={control} name="phone" type="tel" label={t('ecommStore.contact.phone')} autoComplete="tel" slotProps={{ htmlInput: { inputMode: 'tel' } }} required />
      </Box>
      <RhfTextField control={control} name="subject" label={t('ecommStore.contact.subject')} required />
      <RhfTextField control={control} name="description" label={t('ecommStore.complaint.description')} multiline minRows={4} required />
      {signedIn ? null : <CaptchaField control={control} name="captcha" captcha={captcha} copy={captchaCopy(t)} />}
      <Stack aria-live="assertive">{error ? <Alert severity="error">{error}</Alert> : null}</Stack>
      <DuncitButton type="submit" variant="contained" size="large" loading={formState.isSubmitting} sx={{ alignSelf: 'flex-start' }}>
        {t('ecommStore.complaint.send')}
      </DuncitButton>
    </Stack>
  );
}
