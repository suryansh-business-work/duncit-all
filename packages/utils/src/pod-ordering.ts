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

/** A list with an ⓘ beside its title: Happening nearby, Previous pods, Search results and Pod Shop. */
export type OrderingList = 'pods' | 'previous' | 'search' | 'shop';

export interface OrderingReason {
  key: 'city' | 'soonest' | 'latest' | 'ads' | 'week' | 'followers' | 'tie' | 'match' | 'name';
  title: string;
  text: string;
}

export interface OrderingQuick {
  title: string;
  reasons: OrderingReason[];
}

/**
 * The short answer behind the ⓘ: why this list starts the way it does, in at most three reasons.
 * The full rules are podOrderingSections above; both describe the same sorting code.
 */
export function podOrderingQuick(t: CommTranslate, list: OrderingList): OrderingQuick {
  const reason = (key: OrderingReason['key'], title: string, text: string): OrderingReason => ({ key, title, text });
  const city = t('mweb.podOrdering.quick.cityTitle');
  switch (list) {
    case 'pods':
      return {
        title: t('mweb.podOrdering.quick.whyPods'),
        reasons: [
          reason('city', city, t('mweb.podOrdering.quick.cityUpcoming')),
          reason('soonest', t('mweb.podOrdering.quick.soonestTitle'), t('mweb.podOrdering.quick.soonestText')),
          reason('ads', t('mweb.podOrdering.quick.adsTitle'), t('mweb.podOrdering.quick.adsText')),
        ],
      };
    case 'previous':
      return {
        title: t('mweb.podOrdering.quick.whyPods'),
        reasons: [
          reason('city', city, t('mweb.podOrdering.quick.cityPast')),
          reason('latest', t('mweb.podOrdering.quick.latestTitle'), t('mweb.podOrdering.quick.latestText')),
        ],
      };
    case 'search':
      return {
        title: t('mweb.podOrdering.quick.whyResults'),
        reasons: [
          reason('week', t('mweb.podOrdering.quick.weekTitle'), t('mweb.podOrdering.searchWeek')),
          reason('followers', t('mweb.podOrdering.quick.followersTitle'), t('mweb.podOrdering.searchFollowers')),
          reason('tie', t('mweb.podOrdering.quick.tieTitle'), t('mweb.podOrdering.searchTie')),
        ],
      };
    case 'shop':
      return {
        title: t('mweb.podOrdering.quick.whyProducts'),
        reasons: [
          reason('match', t('mweb.podOrdering.quick.matchTitle'), t('mweb.podOrdering.shopMatch')),
          reason('name', t('mweb.podOrdering.quick.nameTitle'), t('mweb.podOrdering.shopName')),
        ],
      };
  }
}
