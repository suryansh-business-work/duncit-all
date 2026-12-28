import { Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import RhfNumberField from '../../../components/form/RhfNumberField';
import RhfSwitch from '../../../components/form/RhfSwitch';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import { TWO_COLUMNS } from '../../../lib/layout';
import type { OfferPopup } from '../../../queries/offer-popup';
import { makePopupSchema, toPopupInput, toPopupValues, type PopupValues } from './popup.types';

interface PopupFormProps {
  popup: OfferPopup;
  busy: boolean;
  onSubmit: (input: ReturnType<typeof toPopupInput>) => Promise<unknown>;
}

/** The first-order popup: its code, when it shows, and the words beside each permission box. */
export default function PopupForm({ popup, busy, onSubmit }: Readonly<PopupFormProps>) {
  const { t, form } = useSchemaForm<PopupValues>(makePopupSchema, toPopupValues(popup));
  const { control, handleSubmit } = form;
  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(toPopupInput(values)))} aria-label={t('ecommPortal.nav.offerPopup')}>
      <Stack spacing={1}>
        <RhfSwitch control={control} name="enabled" label={t('ecommPortal.offerPopup.enabled')} hint={t('ecommPortal.offerPopup.enabledHint')} />
        <Box sx={TWO_COLUMNS}>
          <RhfTextField control={control} name="coupon_code" label={t('ecommPortal.coupons.code')} hint={t('ecommPortal.offerPopup.codeHint')} />
          <RhfNumberField control={control} name="delay_seconds" label={t('ecommPortal.offerPopup.delay')} hint={t('ecommPortal.offerPopup.delayHint')} whole required />
        </Box>
        <RhfTextField control={control} name="body" label={t('ecommPortal.offerPopup.body')} hint={t('ecommPortal.offerPopup.bodyHint')} />
        <Box sx={TWO_COLUMNS}>
          <RhfTextField control={control} name="gift_label" label={t('ecommPortal.offerPopup.giftLabel')} hint={t('ecommPortal.offerPopup.giftLabelHint')} />
          <RhfTextField control={control} name="gift_url" label={t('ecommPortal.offerPopup.giftUrl')} hint={t('ecommPortal.offerPopup.giftUrlHint')} />
        </Box>
        <RhfTextField control={control} name="whatsapp_text" label={t('ecommPortal.offerPopup.whatsappText')} hint={t('ecommPortal.offerPopup.consentHint')} required multiline />
        <RhfTextField control={control} name="email_text" label={t('ecommPortal.offerPopup.emailText')} hint={t('ecommPortal.offerPopup.consentHint')} required multiline />
        <Box>
          <DuncitButton type="submit" variant="contained" loading={busy}>
            {t('shell.common.save')}
          </DuncitButton>
        </Box>
      </Stack>
    </form>
  );
}
