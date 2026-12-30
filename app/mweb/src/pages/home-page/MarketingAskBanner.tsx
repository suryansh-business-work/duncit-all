import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton, DuncitRoundButton } from '@duncit/buttons';
import { asksForMarketingAnswer } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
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
    <Alert data-testid="marketing-ask-banner" severity="info" icon={false} sx={{ '& .MuiAlert-message': { width: '100%' } }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
          {t('privacy.marketing.askTitle')}
        </Typography>
        <DuncitButton data-testid="marketing-ask-choose" size="small" variant="contained" onClick={() => navigate('/account/marketing-preference')}>
          {t('privacy.marketing.askChoose')}
        </DuncitButton>
        <DuncitRoundButton data-testid="marketing-ask-close" tone="surface" aria-label={t('privacy.marketing.askDismiss')} onClick={close}>
          <CloseIcon />
        </DuncitRoundButton>
      </Stack>
    </Alert>
  );
}
