import { useId, type ReactNode } from 'react';
import { FormControl, FormControlLabel, FormHelperText, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';

import { useStoreSettings } from '../../../app/providers/StoreSettingsProvider';
import type { StoreCheckoutMethod, StoreCheckoutQuote, StoreCodBlock } from '../../../graphql/cart';
import { useMoney } from '../../../lib/money';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';

const COD_BLOCK_KEYS: Record<StoreCodBlock, string> = {
  DISABLED: 'ecommStore.payment.codBlock.disabled',
  PRODUCT: 'ecommStore.payment.codBlock.product',
  PINCODE: 'ecommStore.payment.codBlock.pincode',
  MIN_ORDER: 'ecommStore.payment.codBlock.minOrder',
  MAX_ORDER: 'ecommStore.payment.codBlock.maxOrder',
  NOT_SERVICEABLE: 'ecommStore.payment.codBlock.notServiceable',
};

/** One way to pay, as its own edged row: red edge and sand once picked. */
const optionSx = (selected: boolean) => ({
  m: 0,
  px: '16px',
  py: '12px',
  gap: '12px',
  border: 1,
  borderColor: selected ? T.brand : T.border,
  bgcolor: selected ? T.brandTint : 'transparent',
  borderRadius: `${T.radius.card}px`,
  '& .MuiFormControlLabel-label': { flexGrow: 1 },
});

function OptionWords({ icon, name, note }: Readonly<{ icon: ReactNode; name: string; note?: ReactNode }>) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: '12px', color: T.ctaInk }}>
      {icon}
      <Stack>
        <Typography sx={{ fontWeight: 700, color: T.ink }}>{name}</Typography>
        {note}
      </Stack>
    </Stack>
  );
}

interface PickerProps {
  quote: StoreCheckoutQuote;
  method: StoreCheckoutMethod;
  onChange: (method: StoreCheckoutMethod) => void;
}

/** Pay online, or Cash on Delivery, with the reason when COD is not on offer. */
export function PaymentMethodPicker({ quote, method, onChange }: Readonly<PickerProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  const settings = useStoreSettings();
  const labelId = useId();
  const codReason = quote.cod_block ? t(COD_BLOCK_KEYS[quote.cod_block]) : '';
  return (
    <FormControl>
      <FormLabel id={labelId} sx={{ fontWeight: 800, color: 'text.primary' }}>
        {t('ecommStore.payment.title')}
      </FormLabel>
      <RadioGroup aria-labelledby={labelId} value={method} onChange={(event) => onChange(event.target.value as StoreCheckoutMethod)} sx={{ gap: '10px', pt: '12px' }}>
        <FormControlLabel
          value="ONLINE"
          control={<Radio />}
          labelPlacement="start"
          sx={optionSx(method === 'ONLINE')}
          label={
            <OptionWords
              icon={<CreditCardOutlinedIcon />}
              name={t('ecommStore.payment.online')}
              note={
                settings.prepaid_discount_pct > 0 ? (
                  <Typography variant="caption" color="success.main">
                    {t('ecommStore.payment.prepaidOffer', { vars: { pct: settings.prepaid_discount_pct } })}
                  </Typography>
                ) : null
              }
            />
          }
        />
        <FormControlLabel
          value="COD"
          disabled={!quote.cod_available}
          control={<Radio />}
          labelPlacement="start"
          sx={optionSx(method === 'COD')}
          label={
            <OptionWords
              icon={<LocalShippingOutlinedIcon />}
              name={t('ecommStore.payment.cod')}
              note={
                settings.cod_fee > 0 ? (
                  <Typography variant="caption" color="text.secondary">
                    {t('ecommStore.payment.codFee', { vars: { fee: money(settings.cod_fee) } })}
                  </Typography>
                ) : null
              }
            />
          }
        />
      </RadioGroup>
      {codReason ? <FormHelperText>{codReason}</FormHelperText> : null}
    </FormControl>
  );
}
