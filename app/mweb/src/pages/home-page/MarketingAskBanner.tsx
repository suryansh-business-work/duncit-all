import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { asksForMarketingAnswer } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { rememberMarketingAskDismissal, wasMarketingAskDismissed } from '../../lib/marketing-ask-dismissal';
import { MY_MARKETING_CONSENTS, type MarketingConsent } from '../marketing-preference-page/queries';

/**
 * Asks a member, once, to say yes or no to offers and news: shown while a
 * channel is on with no answer on record, until they close it on this browser.
 * Native twin: components/home/MarketingAskBanner.
 */
export default function MarketingAskBanner({ userId }: Readonly<{ userId?: string }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [closedFor, setClosedFor] = useState('');
  const closed = !userId || closedFor === userId || wasMarketingAskDismissed(userId);
  const { data } = useQuery<{ myMarketingConsents: MarketingConsent[] }>(MY_MARKETING_CONSENTS, {
    skip: closed,
    fetchPolicy: 'cache-and-network',
  });
  if (closed || !asksForMarketingAnswer(data?.myMarketingConsents)) return null;

  const close = () => {
    setClosedFor(userId);
    rememberMarketingAskDismissal(userId);
  };

  return (
    <Stack
      data-testid="marketing-ask-banner"
      direction="row"
      spacing={1.5}
      sx={{ ...SURFACE_SX, alignItems: 'center', px: 2, py: 1.75 }}
    >
      <Typography sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600 }}>{t('privacy.marketing.askTitle')}</Typography>
      <DuncitButton data-testid="marketing-ask-choose" size="small" variant="contained" onClick={() => navigate('/account/marketing-preference')}>
        {t('privacy.marketing.askChoose')}
      </DuncitButton>
      <DuncitIconButton
        data-testid="marketing-ask-close"
        aria-label={t('privacy.marketing.askDismiss')}
        onClick={close}
        size="small"
        sx={{ p: 0.25, color: 'text.secondary' }}
      >
        <CloseIcon sx={{ fontSize: 20 }} />
      </DuncitIconButton>
    </Stack>
  );
}
