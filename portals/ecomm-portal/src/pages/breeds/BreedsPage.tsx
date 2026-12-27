import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Avatar, Chip } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import ListEditorPage from '../../components/ListEditorPage';
import RowMeta from '../../components/RowMeta';
import ViewOnStoreButton from '../../components/ViewOnStoreButton';
import { useListEditor } from '../../components/useListEditor';
import { storeLinks } from '../../lib/store-links';
import { DELETE_BREED, REORDER_BREEDS, SAVE_BREED, STORE_BREEDS, type NamedBreed, type StoreBreed } from '../../queries/breeds';
import BreedForm, { BREED_PET_KEYS } from './breed-form';
import NamedBreeds from './NamedBreeds';

const DOCS = { save: SAVE_BREED, remove: DELETE_BREED, reorder: REORDER_BREEDS, list: STORE_BREEDS };

/** The breeds shoppers can say they have, and how many said so. Votes come only from shoppers. */
export default function BreedsPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(STORE_BREEDS, { fetchPolicy: 'cache-and-network' });
  const editor = useListEditor<StoreBreed>(DOCS);
  const [start, setStart] = useState<NamedBreed | null>(null);
  const open = (named: NamedBreed | null) => {
    setStart(named);
    editor.setEditing('new');
  };
  return (
    <ListEditorPage<StoreBreed>
      title={t('ecommPortal.nav.breeds')}
      subtitle={t('ecommPortal.breeds.subtitle')}
      addLabel={t('ecommPortal.breeds.add')}
      emptyText={t('ecommPortal.breeds.empty')}
      items={data?.storeAdminBreeds ?? []}
      loading={loading}
      error={error}
      editor={editor}
      onAdd={() => open(null)}
      intro={<NamedBreeds names={data?.storeAdminNamedBreeds ?? []} onList={open} />}
      deleteMessage={t('ecommPortal.breeds.deleteMessage')}
      extraActions={<ViewOnStoreButton href={storeLinks.breeds()} label={t('ecommPortal.breeds.view')} />}
      getName={(breed) => breed.name}
      renderLeading={(breed) => <Avatar src={breed.image_url} alt="" />}
      renderSecondary={(breed) => (
        <RowMeta slug={breed.slug} active={breed.is_active}>
          <Chip size="small" variant="outlined" label={t(BREED_PET_KEYS[breed.pet])} />
          <span>{t('ecommPortal.breeds.votes', { count: breed.votes })}</span>
        </RowMeta>
      )}
      renderForm={(props) => <BreedForm {...props} start={start} />}
      testId="breeds-page"
    />
  );
}
