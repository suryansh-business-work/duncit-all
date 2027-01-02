import { Stack } from '@mui/material';
import { useNavigate } from 'react-router';
import PageHeader from '../../components/PageHeader';
import SearchPillField from '../pod-list/SearchPillField';
import { useTranslation } from '../../i18n/useTranslation';

interface PodIdeasHeaderProps {
  search: string;
  setSearch: (v: string) => void;
}

/** Back + "Pod Ideas", then the search pill — the same bar native's StackScreen
 * draws for Pod Ideas. */
export default function PodIdeasHeader({ search, setSearch }: Readonly<PodIdeasHeaderProps>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Stack spacing={2} data-testid="pod-ideas-header" sx={{ mb: 2.5 }}>
      <PageHeader testId="pod-ideas-title" title={t('mweb.podIdeas.podIdeas')} onBack={() => navigate(-1)} />
      <SearchPillField
        placeholder={t('mweb.podIdeas.searchIdeas')}
        value={search}
        onChange={setSearch}
        testId="pod-ideas-search"
      />
    </Stack>
  );
}
