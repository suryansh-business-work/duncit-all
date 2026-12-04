import { Alert } from '@mui/material';
import { logs } from '@duncit/logs';
import { Loader, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { BannerKitForm, type BannerKitEntity } from './banner-kit-form';
import LoadErrorAlert from './LoadErrorAlert';
import { useBannerKit } from './useBannerKit';

interface Props {
  entity: BannerKitEntity;
  /** The picked venue's id; a host reads their own kit. */
  venueId?: string;
}

/**
 * A venue's or a host's banner kit, read and saved by its owner — the Partner
 * app's BannerKitPanel (mode "owner") and native's BannerKitCard. Loading, a
 * failed read (with Try again) and a missing record each say so. The server
 * decides who may save, never this card.
 */
export default function BannerKitCard({ entity, venueId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { record, loading, error, refetch, save } = useBannerKit(entity, venueId);

  let body;
  if (loading) {
    body = <Loader size={24} sx={{ py: 3 }} />;
  } else if (error) {
    body = <LoadErrorAlert testId="banner-kit-load-error" message={parseApiError(error)} onRetry={() => refetch()} />;
  } else if (record) {
    body = (
      <BannerKitForm
        entity={entity}
        name={record.name}
        kit={record.banner_kit}
        onSave={async (input) => {
          try {
            await save(record.id, input);
          } catch (e) {
            logs.mWeb.warn('BannerKitCard', 'save', { error: e, entity, id: record.id });
            throw e;
          }
        }}
      />
    );
  } else {
    body = (
      <Alert severity="warning" data-testid="banner-kit-not-found">
        {t('ui.queryGuard.notFound')}
      </Alert>
    );
  }

  return (
    <SectionCard title={t('shell.bannerKit.title')} subtitle={t('shell.bannerKit.subtitle')}>
      {body}
    </SectionCard>
  );
}
