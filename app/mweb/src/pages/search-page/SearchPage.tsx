import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Box, Container, Stack } from '@mui/material';
import PageHeader from '../../components/PageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import SearchBar from './SearchBar';
import SearchResults from './SearchResults';
import CategoryActions from './CategoryActions';
import SearchBrowse from './SearchBrowse';
import { useSearchDiscovery, useSearchCategories } from './useSearchDiscovery';
import { useFollowedClubs } from '../../hooks/useFollowedClubs';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { clubUrl, podUrl } from '../../utils/seoUrls';
import type { SearchSort } from './searchSort';

/** The full Home Page > Search experience: live suggestions, category quick
 * actions, club-grouped results (Happening This Week / More Clubs), sort & filter
 * and discovery-oriented empty states. Mirrors the native app's SearchScreen. */
export default function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(() => params.get('q') ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [sort, setSort] = useState<SearchSort>('RELEVANCE');

  const debounced = useDebouncedValue(text.trim());
  const { tree, groups, nameOf } = useSearchCategories();
  const { happening, moreClubs, loading, active, refetch } = useSearchDiscovery(debounced, categoryId);
  const follow = useFollowedClubs();

  useEffect(() => {
    setParams(debounced ? { q: debounced } : {}, { replace: true });
  }, [debounced, setParams]);

  const handleToggleFollow = async (clubId: string) => {
    try {
      await follow.toggle(clubId);
      if (active) await refetch();
    } catch {
      // The follow mutation surfaces its own error; nothing extra to do here.
    }
  };

  const openClub = (slug: string) => navigate(clubUrl(slug));
  const openPod = (clubSlug: string, podSlug: string) => navigate(podUrl(clubSlug, podSlug));

  const pickCategory = (id: string) => {
    setCategoryId(id);
    setText('');
  };

  return (
    <Container data-testid="search-page" maxWidth="md"
      disableGutters
      sx={{ pb: 2 }}>
      <PageHeader testId="search-page-header" title={t('mweb.common.search')} onBack={() => navigate(-1)} />
      <Box
        data-testid="search-page-search-bar"
        sx={{ position: 'sticky', top: 0, zIndex: 4, pt: 0.5, pb: 2.5, bgcolor: 'background.default' }}
      >
        <SearchBar value={text} onChange={setText} onPick={setText} />
      </Box>
      {active ? (
        <SearchResults
          happening={happening}
          moreClubs={moreClubs}
          loading={loading}
          keyword={debounced}
          sort={sort}
          onSortChange={setSort}
          categories={tree}
          categoryId={categoryId}
          onCategoryChange={setCategoryId}
          categoryNameOf={nameOf}
          isFollowing={follow.isFollowing}
          followBusy={follow.loading}
          onToggleFollow={handleToggleFollow}
          onOpenClub={openClub}
          onOpenPod={openPod}
          onShareIdea={() => navigate('/pod-ideas')}
          onEarn={() => navigate('/earn')}
        />
      ) : (
        <Stack spacing={2.5}>
          <SearchBrowse
            happening={happening}
            moreClubs={moreClubs}
            categoryNameOf={nameOf}
            onOpenClub={openClub}
            onOpenPod={openPod}
          />
          <CategoryActions groups={groups} onSelect={pickCategory} />
        </Stack>
      )}
    </Container>
  );
}
