import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Stack } from '@mui/material';
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined';
import { useUserInfo } from '../../user-info/useUserInfo';
import EmptyState from '../../components/EmptyState';
import SectionHeader from '../../components/SectionHeader';
import { PUBLIC_FINANCE } from '../checkout-page/queries';
import { useTranslation } from '../../i18n/useTranslation';
import MyCardTile from './MyCardTile';
import { MY_GIFT_CARDS, type MyGiftCards } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** My cards: the ones the caller holds (or redeemed), then the ones they
 * gifted away. */
export default function MyCardsTab() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ myGiftCards: MyGiftCards }>(MY_GIFT_CARDS, {
    fetchPolicy: 'cache-and-network',
  });
  const { data: financeData } = useQuery<any>(PUBLIC_FINANCE);
  // Already cached by the session load — the share message needs the holder's name.
  const { me } = useUserInfo();

  const currencySymbol = financeData?.publicFinanceSettings?.currency_symbol ?? '₹';
  const senderName = me?.full_name ?? '';
  const owned = data?.myGiftCards?.owned ?? [];
  const gifted = data?.myGiftCards?.gifted ?? [];

  if (loading && !data) {
    return (
      <Stack
        data-testid="gift-cards-loading"
        sx={{
          alignItems: "center",
          py: 4
        }}>
        <CircularProgress size={24} aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  }

  return (
    <Stack data-testid="gift-cards-my-cards-tab" spacing={2} sx={RISE_CHILDREN_SX}>
      {error && <Alert data-testid="gift-cards-error" severity="error">{t('mweb.giftCards.loadError')}</Alert>}
      {!error && owned.length === 0 && gifted.length === 0 && (
        <EmptyState testId="gift-cards-empty" icon={<CardGiftcardOutlinedIcon />} title={t('mweb.giftCards.myCardsEmpty')} />
      )}
      {owned.map((card) => (
        <MyCardTile key={card.id} card={card} currencySymbol={currencySymbol} senderName={senderName} />
      ))}
      {gifted.length > 0 && (
        <>
          <SectionHeader testId="gift-cards-gifted-header" title={t('mweb.giftCards.giftedHeading')} />
          {gifted.map((card) => (
            <MyCardTile
              key={card.id}
              card={card}
              currencySymbol={currencySymbol}
              senderName={senderName}
              showRecipient
            />
          ))}
        </>
      )}
    </Stack>
  );
}
