import { useMutation, useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { runAction } from '../../lib/actions';
import { OFFER_POPUP, SAVE_OFFER_POPUP } from '../../queries/offer-popup';
import OfferContacts from './OfferContacts';
import PopupForm from './popup-form';

/** The store's one popup, and everyone who asked for its code. */
export default function OfferPopupPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(OFFER_POPUP, { fetchPolicy: 'cache-and-network' });
  const [save, saveState] = useMutation(SAVE_OFFER_POPUP, { refetchQueries: [OFFER_POPUP] });
  const popup = data?.storeAdminOfferPopup;
  return (
    <Stack spacing={3}>
      <PageHeader title={t('ecommPortal.nav.offerPopup')} subtitle={t('ecommPortal.offerPopup.subtitle')} />
      <SectionCard title={t('ecommPortal.offerPopup.settings')}>
        <QueryGuard loading={loading && !popup} error={error}>
          {() => popup && <PopupForm popup={popup} busy={saveState.loading} onSubmit={(input) => runAction(() => save({ variables: { input } }), t('ecommPortal.common.saved'))} />}
        </QueryGuard>
      </SectionCard>
      <SectionCard title={t('ecommPortal.offerPopup.contacts')} subtitle={t('ecommPortal.offerPopup.contactsHint')}>
        <OfferContacts />
      </SectionCard>
    </Stack>
  );
}
