import { useQuery } from '@apollo/client/react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs } from '@duncit/tabs';
import ListEditorPage from '../../components/ListEditorPage';
import ShowWindow from '../../components/ShowWindow';
import { useListEditor } from '../../components/useListEditor';
import ViewOnStoreButton from '../../components/ViewOnStoreButton';
import { storeLinks } from '../../lib/store-links';
import { DELETE_BANNER, REORDER_BANNERS, SAVE_BANNER, STORE_BANNERS, type StoreBanner, type StoreBannerKind } from '../../queries/banners';
import BannerForm from './banner-form';

const DOCS = { save: SAVE_BANNER, remove: DELETE_BANNER, reorder: REORDER_BANNERS, list: STORE_BANNERS };

type BannersTab = 'strips' | 'page-banners';
const KIND_OF: Record<BannersTab, StoreBannerKind> = { strips: 'STRIP', 'page-banners': 'PAGE' };
export const bannersTabPath = (tab: BannersTab): string => `/banners/${tab}`;
const isBannersTab = (tab: string | undefined): tab is BannersTab => tab !== undefined && Object.hasOwn(KIND_OF, tab);

/** The pages a page banner names, "Every page" when it names none. */
function BannerMeta({ banner }: Readonly<{ banner: StoreBanner }>) {
  const { t } = useTranslation();
  const pages = banner.pages.length > 0 ? banner.pages : [t('ecommPortal.banners.everyPage')];
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.5 }}>
      {banner.is_active ? null : <Chip size="small" variant="outlined" label={t('shell.common.inactive')} />}
      {pages.map((page) => (
        <Chip key={page} size="small" variant="outlined" label={page} />
      ))}
      <ShowWindow from={banner.starts_at} to={banner.ends_at} />
    </Stack>
  );
}

function BannerList({ tab }: Readonly<{ tab: BannersTab }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const kind = KIND_OF[tab];
  const { data, loading, error } = useQuery(STORE_BANNERS, { variables: { kind }, fetchPolicy: 'cache-and-network' });
  const editor = useListEditor<StoreBanner>(DOCS);
  const strip = kind === 'STRIP';
  return (
    <ListEditorPage<StoreBanner>
      title={t('ecommPortal.nav.banners')}
      subtitle={t(strip ? 'ecommPortal.banners.stripsSubtitle' : 'ecommPortal.banners.pagesSubtitle')}
      addLabel={t(strip ? 'ecommPortal.banners.addStrip' : 'ecommPortal.banners.addPage')}
      emptyText={t(strip ? 'ecommPortal.banners.stripsEmpty' : 'ecommPortal.banners.pagesEmpty')}
      items={data?.storeAdminBanners ?? []}
      loading={loading}
      error={error}
      editor={editor}
      extraActions={<ViewOnStoreButton href={storeLinks.home()} label={t('ecommPortal.homePage.viewStore')} />}
      intro={
        <DuncitTabs
          items={[
            { value: 'strips', label: t('ecommPortal.banners.tabStrips') },
            { value: 'page-banners', label: t('ecommPortal.banners.tabPages') },
          ]}
          value={tab}
          onChange={(next) => navigate(bannersTabPath(next as BannersTab), { replace: true })}
          aria-label={t('ecommPortal.nav.banners')}
        />
      }
      getName={(banner) => banner.name}
      renderSecondary={(banner) => <BannerMeta banner={banner} />}
      renderForm={(props) => <BannerForm {...props} kind={kind} />}
      testId="banners-page"
    />
  );
}

/** The pet store's own strips and page banners. The Website portal's belong to other sites and never show here. */
export default function BannersPage() {
  const { tab } = useParams<{ tab: string }>();
  if (!isBannersTab(tab)) return <Navigate to={bannersTabPath('strips')} replace />;
  return <BannerList key={tab} tab={tab} />;
}
