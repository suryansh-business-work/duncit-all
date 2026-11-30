import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import DetailHeader from '../../../components/detail/DetailHeader';
import DetailPageState, { isNotFoundError } from '../../../components/detail/DetailPageState';
import { useCanWrite } from '../../../lib/roles';
import { useCurrencySymbol } from '../../../lib/useCurrencySymbol';
import { useTableRows } from '../../../lib/useTableRows';
import OfferForm from '../offer-form';
import { StateChip } from '../labels';
import MembersSection from '../members/MembersSection';
import { OFFERS_PATH } from '../paths';
import UsagesTable from '../UsagesTable';
import OfferStatTiles from '../dashboard/OfferStatTiles';
import {
  COMMISSION_OFFER_CURRENCY,
  COMMISSION_OFFER_STATS,
  COMMISSION_OFFER_USAGES_TABLE,
  type CommissionOffer,
  type CommissionOfferStats,
  type OfferUsage,
} from '../queries';
import OfferActions from './OfferActions';
import { useOfferEditor } from './useOfferEditor';

/** What one campaign has done so far, who it was given to and the pods that used it. */
function OfferResults({ offer, canWrite }: Readonly<{ offer: CommissionOffer; canWrite: boolean }>) {
  const { t } = useTranslation();
  const symbol = useCurrencySymbol(COMMISSION_OFFER_CURRENCY);
  const { data, loading } = useQuery<{ commissionOfferStats: CommissionOfferStats }>(COMMISSION_OFFER_STATS, {
    variables: { offer_id: offer.id, months: 12 },
    fetchPolicy: 'cache-and-network',
  });
  const { fetchRows } = useTableRows<OfferUsage>(COMMISSION_OFFER_USAGES_TABLE, 'commissionOfferUsagesTable', { offer_id: offer.id });
  const stats = data?.commissionOfferStats;
  return (
    <>
      <OfferStatTiles stats={stats} symbol={symbol} loading={loading && !stats} />
      <MembersSection offer={offer} canWrite={canWrite} />
      <SectionCard title={t('loyalty.commissionOffers.usageTitle')} subtitle={t('loyalty.commissionOffers.usageSubtitle')}>
        <UsagesTable tableId="loyalty-commission-offer-pods" fetchRows={fetchRows} symbol={symbol} showOffer={false} />
      </SectionCard>
    </>
  );
}

function OfferEditor({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isNew = id === 'new';
  const canWrite = useCanWrite();
  const editor = useOfferEditor(isNew ? null : id, OFFERS_PATH);
  const { offer } = editor;

  const page = (
    <Stack spacing={2.5}>
      <DetailHeader
        backTo={OFFERS_PATH}
        backLabel={t('loyalty.commissionOffers.backToList')}
        title={offer?.name ?? t('loyalty.commissionOffers.newTitle')}
        subtitle={offer ? undefined : t('loyalty.commissionOffers.newSubtitle')}
        status={offer ? <StateChip state={offer.state} t={t} /> : undefined}
        actions={
          offer && canWrite ? (
            <OfferActions offer={offer} busy={editor.acting} onMove={editor.moveTo} onDelete={editor.removeDraft} />
          ) : undefined
        }
      />
      <OfferForm
        offer={offer}
        busy={editor.saving}
        readOnly={!canWrite}
        errorMessage={editor.error}
        onSubmit={editor.save}
        onCancel={() => navigate(OFFERS_PATH)}
      />
      {offer && <OfferResults offer={offer} canWrite={canWrite} />}
    </Stack>
  );

  if (isNew) return page;
  return (
    <DetailPageState
      loading={editor.loading && !offer}
      error={editor.loadError}
      notFound={isNotFoundError(editor.loadError) || (!editor.loading && !editor.loadError && !offer)}
      onRetry={() => editor.refetch()}
    >
      {offer && page}
    </DetailPageState>
  );
}

/**
 * Loyalty > Commission Offers > one campaign: create it, edit it, publish it, and see what came of it.
 * Keyed, so a new campaign's page opens fresh once it is saved. Turned into it instead, the page that
 * was skipping the read starts it while React Router still holds the move to it as a transition, is
 * re-rendered as the page that skips it, and on a slow device never gets there.
 */
export default function OfferPage() {
  const { id = '' } = useParams<{ id: string }>();
  return <OfferEditor key={id} id={id} />;
}
