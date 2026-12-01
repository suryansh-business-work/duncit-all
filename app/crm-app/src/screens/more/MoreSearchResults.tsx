import { useNavigation, type NavigationProp } from '@react-navigation/native';

import { EmptyState } from '@/components/mobile/EmptyState';
import { ListRow } from '@/components/mobile/ListRow';
import { ListSection } from '@/components/mobile/ListSection';
import { useTranslation } from '@/hooks/useTranslation';
import { openNavTarget } from '@/navigation/navTarget';
import type { AppStackParamList } from '@/navigation/types';
import type { MorePage } from './moreSearch';

/** The pages that match, each with the group it is in. */
export function MoreSearchResults({ pages }: Readonly<{ pages: readonly MorePage[] }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const open = (page: MorePage) => {
    if (page.open) page.open();
    else if (page.tab) navigation.navigate('Tabs', { screen: page.tab });
    else openNavTarget(navigation, page.target);
  };
  if (pages.length === 0) {
    return (
      <EmptyState
        icon="search-off"
        title={t('shell.chrome.noMenuMatch')}
        testID="more-search-empty"
      />
    );
  }
  return (
    <ListSection testID="more-search-results">
      {pages.map((page) => (
        <ListRow
          key={page.key}
          icon={page.icon}
          title={page.title}
          subtitle={page.section}
          onPress={() => open(page)}
          testID={`more-found-${page.key}`}
        />
      ))}
    </ListSection>
  );
}
