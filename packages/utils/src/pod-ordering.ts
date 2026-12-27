import type { CommTranslate } from './comm-preference';

/** One list a person browses, and what decides its order: the strongest reason first. */
export interface OrderingSection {
  key: 'pods' | 'clubs' | 'map' | 'search' | 'explore' | 'shop' | 'ads';
  title: string;
  points: string[];
}

/**
 * How pods, clubs and Pod Shop products are ordered, in words mWeb and the native app share.
 * It describes the code that sorts them (useHomeData / useHomeFeed, pod.nearby, search.service,
 * exploreFilters, sortShopProducts): change the order there and the words here change too.
 */
export function podOrderingSections(t: CommTranslate): OrderingSection[] {
  return [
    {
      key: 'pods',
      title: t('mweb.podOrdering.pods'),
      points: [t('mweb.podOrdering.podsMatch'), t('mweb.podOrdering.podsSoonest'), t('mweb.podOrdering.podsSort'), t('mweb.podOrdering.podsPrevious')],
    },
    { key: 'clubs', title: t('mweb.podOrdering.clubs'), points: [t('mweb.podOrdering.clubsName')] },
    { key: 'map', title: t('mweb.podOrdering.map'), points: [t('mweb.podOrdering.mapDistance'), t('mweb.podOrdering.mapTime')] },
    {
      key: 'search',
      title: t('mweb.podOrdering.search'),
      points: [t('mweb.podOrdering.searchWeek'), t('mweb.podOrdering.searchFollowers'), t('mweb.podOrdering.searchTie')],
    },
    { key: 'explore', title: t('mweb.podOrdering.explore'), points: [t('mweb.podOrdering.exploreDate'), t('mweb.podOrdering.exploreTrending')] },
    { key: 'shop', title: t('mweb.podOrdering.shop'), points: [t('mweb.podOrdering.shopMatch'), t('mweb.podOrdering.shopName')] },
    { key: 'ads', title: t('mweb.podOrdering.ads'), points: [t('mweb.podOrdering.adsApart')] },
  ];
}
