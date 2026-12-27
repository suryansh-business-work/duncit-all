import { useId, useState } from 'react';
import { Box, Dialog, Link, Stack, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { DuncitButton } from '@duncit/buttons';

import type { StoreClaimedOffer, StoreOfferPopup } from '../../graphql/offer';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { CircleButton } from '../CircleButton';
import { CopyCode } from '../CopyCode';
import { OfferForm } from './offer.form';
import { useOfferTiming } from './useOfferTiming';

/** The code, how to use it, and the gift that came with it. */
function Claimed({ claimed, onClose }: Readonly<{ claimed: StoreClaimedOffer; onClose: () => void }>) {
  const { t } = useStoreT();
  return (
    <Stack role="status" sx={{ gap: '16px', alignItems: 'flex-start' }}>
      <Typography>{t('ecommStore.offer.yourCode')}</Typography>
      <CopyCode code={claimed.code} />
      {claimed.gift_url ? (
        <Link href={claimed.gift_url} target="_blank" rel="noopener noreferrer" sx={{ fontWeight: 600 }}>
          {claimed.gift_label || t('ecommStore.offer.gift')} {t('ecommStore.common.opensNewTab')}
        </Link>
      ) : null}
      <DuncitButton variant="contained" size="large" onClick={onClose}>
        {t('ecommStore.cart.startShopping')}
      </DuncitButton>
    </Stack>
  );
}

function OfferWords({ offer }: Readonly<{ offer: StoreOfferPopup }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const lines = [offer.body, offer.min_order_amount > 0 ? t('ecommStore.combos.minOrder', { vars: { amount: money(offer.min_order_amount) } }) : ''].filter(Boolean);
  return lines.map((line) => (
    <Typography key={line} color="text.secondary">
      {line}
    </Typography>
  ));
}

/** The store's only popup: the first-order offer. */
export function OfferPopup() {
  const { t } = useStoreT();
  const titleId = useId();
  const { offer, open, close, remember } = useOfferTiming();
  const [claimed, setClaimed] = useState<StoreClaimedOffer | null>(null);
  if (!offer) return null;
  const titleKey = offer.new_customers_only ? 'ecommStore.offer.firstTitle' : 'ecommStore.offer.title';
  return (
    <Dialog open={open} onClose={close} aria-labelledby={titleId} fullWidth maxWidth="xs">
      <Box sx={{ position: 'relative', px: { xs: '20px', sm: '32px' }, pt: '32px', pb: '28px' }}>
        <CircleButton aria-label={t('ecommStore.common.close')} onClick={close} sx={{ position: 'absolute', right: 12, top: 12, bgcolor: 'transparent' }}>
          <CloseRoundedIcon />
        </CircleButton>
        <Typography id={titleId} variant="h2" sx={{ fontSize: { xs: '1.75rem', sm: '2.125rem' }, pr: '40px', color: T.ink }}>
          {t(titleKey, { vars: { pct: offer.discount_pct } })}
        </Typography>
        <Stack sx={{ mt: '10px', gap: '16px' }}>
          <OfferWords offer={offer} />
          {claimed ? (
            <Claimed claimed={claimed} onClose={close} />
          ) : (
            <OfferForm
              offer={offer}
              onClaimed={(answer) => {
                remember();
                setClaimed(answer);
              }}
            />
          )}
        </Stack>
      </Box>
    </Dialog>
  );
}
