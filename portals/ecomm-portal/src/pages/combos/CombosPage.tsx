import { useQuery } from '@apollo/client/react';
import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import ListEditorPage from '../../components/ListEditorPage';
import RowMeta from '../../components/RowMeta';
import ShowWindow from '../../components/ShowWindow';
import ViewOnStoreButton from '../../components/ViewOnStoreButton';
import { useListEditor } from '../../components/useListEditor';
import { money } from '../../lib/format';
import { storeLinks } from '../../lib/store-links';
import { DELETE_COMBO, REORDER_COMBOS, SAVE_COMBO, STORE_COMBOS, type StoreCombo } from '../../queries/combos';
import ComboForm from './combo-form';

const DOCS = { save: SAVE_COMBO, remove: DELETE_COMBO, reorder: REORDER_COMBOS, list: STORE_COMBOS };

/** Products sold together for less: what is in each set, what it costs and when it runs. */
export default function CombosPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(STORE_COMBOS, { fetchPolicy: 'cache-and-network' });
  const editor = useListEditor<StoreCombo>(DOCS);
  return (
    <ListEditorPage<StoreCombo>
      title={t('ecommPortal.nav.combos')}
      subtitle={t('ecommPortal.combos.subtitle')}
      addLabel={t('ecommPortal.combos.add')}
      emptyText={t('ecommPortal.combos.empty')}
      items={data?.storeAdminCombos ?? []}
      loading={loading}
      error={error}
      editor={editor}
      extraActions={<ViewOnStoreButton href={storeLinks.combos()} label={t('ecommPortal.combos.view')} />}
      getName={(combo) => combo.name}
      renderSecondary={(combo) => (
        <RowMeta slug={combo.slug} active={combo.is_active}>
          <span>{t('ecommPortal.combos.priceLine', { vars: { price: money(combo.price), total: money(combo.items_total) } })}</span>
          <span>{t('ecommPortal.combos.products', { count: combo.items.length })}</span>
          {!combo.available && <Chip size="small" color="warning" variant="outlined" label={t('ecommPortal.combos.notAvailable')} />}
          <ShowWindow from={combo.starts_at} to={combo.ends_at} />
        </RowMeta>
      )}
      renderForm={(props) => <ComboForm {...props} />}
      testId="combos-page"
    />
  );
}
